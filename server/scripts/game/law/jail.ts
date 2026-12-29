import { system, type Being, type Spot } from '@uojs/server/scripting';

/**
 * The jail: a walled room off the edge of Felucca and of Trammel,
 * at 5271, 1159 (41 by 33 tiles), where staff send whoever has to be kept
 * out of the game a while.
 *
 * In it, a player (not staff) may not cast a spell ("You cannot cast spells
 * here.", 502629), use a skill (1116000), harm or help anyone (1115999),
 * nor gain in any skill; it is dimmer than day (a light level of 9; see
 * game/world/light-cycle.ts). So nobody leaves it by magic.
 *
 * Staff send someone with "[jail <name>" (or "[jail" and a pick), and let
 * them go with "[jail release <name>", which puts them back where they were
 * taken from; "[jail list" tells who is there. From the panel and the API
 * it is the jail button of a character's page. Someone jailed who is found
 * outside it, however they got out, is put back at once; logged out, they
 * stay jailed until released. One released while logged out is owed their
 * release: they are let out to where they were taken from as they next come
 * into the game, after a restart too.
 *
 * The jail command keeps who is jailed, by whom and from where. A character
 * that logged out in jail may still be deleted.
 */

/** The jail, on Felucca and on Trammel. */
export const JAIL = {
  rect: [5271, 1159, 41, 33] as const,
  maps: [0, 1] as const,
  go: { x: 5275, y: 1163, z: 0 },
};

export interface Jail {
  /** Whether a spot is in the jail. */
  inJail(at: Spot): boolean;
  /** Sends someone to jail, by someone's say-so and for a reason if one is given: an error if they cannot be. */
  jail(who: Being, by: string, reason?: string): string | undefined;
  /** Lets someone go, back to where they were taken from: an error if they cannot be. */
  release(serial: number, by: string, reason?: string): string | undefined;
  /** Who is jailed, by serial: by whom and when, and from where. */
  jailed(): Record<string, { name: string; by: string; at: number; from: Required<Spot> }>;
  /** Who was released while logged out and is let out as they next log in, by serial: by whom, when, and where they go. */
  owed(): Record<string, { name: string; by: string; at: number; from: Required<Spot> }>;
}

export default system(
  'jail',
  ({ engine, shard, store, provide, command, forbid, adjust, onPlaced, onLogin, region }) => {
    type Jailing = { name: string; by: string; at: number; from: Required<Spot> };
    const jailed = (): Record<string, Jailing> =>
      store.get<Record<string, Jailing>>('jailed') ?? {};
    /** Released while logged out: by whom and when (`at`), and where they go as they come back. */
    const owed = (): Record<string, Jailing> => store.get<Record<string, Jailing>>('owed') ?? {};
    const [x0, y0, w, h] = JAIL.rect;
    const inJail = (at: Spot): boolean =>
      (JAIL.maps as readonly number[]).includes(at.map ?? 0) &&
      at.x >= x0 &&
      at.x < x0 + w &&
      at.y >= y0 &&
      at.y < y0 + h;
    const held = (who: Being): boolean => !who.isStaff && who.isPlayer && inJail(who);
    /** The jail's door: Felucca's, or Trammel's for one already on Trammel, if the world has that map. */
    const cell = (who: Being): Required<Spot> => ({
      map: who.map === 1 && engine.maps().some((map) => map.id === 1 && map.open) ? 1 : 0,
      ...JAIL.go,
    });

    for (const map of JAIL.maps) region('Jail', [JAIL.rect], { map });

    forbid('cast', (caster) => (held(caster) ? 'You cannot cast spells here.' : undefined));
    forbid('skill', (by) => (held(by) ? 'You may not use that skill in this area.' : undefined));
    forbid('harm', (by) => (held(by) ? 'You may not do that in this area.' : undefined));
    forbid('help', (by) => (held(by) ? 'You may not do that in this area.' : undefined));
    adjust('skillGain', (who) => (held(who) ? 0 : undefined));

    function jail(who: Being, by: string, reason?: string): string | undefined {
      if (!who.isPlayer) return 'Only players are jailed.';
      if (who.isStaff) return 'Staff are not jailed.';
      if (jailed()[who.serial]) return `${who.name} is jailed already.`;
      const from = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (!engine.teleport(who, cell(who))) return `${who.name} could not be taken there.`;
      who.checkLight();
      store.set('jailed', {
        ...jailed(),
        [who.serial]: { name: who.name, by, at: Date.now(), from },
      });
      who.tell('You have been jailed.');
      shard.emit('jailed', {
        serial: who.serial,
        name: who.name,
        by,
        ...(reason ? { reason } : {}),
      });
      return undefined;
    }

    /** Lets someone in the game out, to where they were taken from (Felucca's spot if that map is closed now). */
    function letOut(who: Being, from: Required<Spot>): void {
      if (inJail(who)) {
        engine.teleport(
          who,
          engine.maps().some((map) => map.id === from.map && map.open) ? from : { ...from, map: 0 },
        );
        who.checkLight();
      }
      who.tell('You have been released from jail.');
    }

    function release(serial: number, by: string, reason?: string): string | undefined {
      const all = { ...jailed() };
      const found = all[serial];
      if (!found) return 'They are not jailed.';
      delete all[serial];
      store.set('jailed', all);
      const who = shard.being(serial);
      // Logged out: let out as they come back, whenever that is.
      const away = !who || who.gone;
      if (away) store.set('owed', { ...owed(), [serial]: { ...found, by, at: Date.now() } });
      else if (who) letOut(who, found.from);
      shard.emit('released', {
        serial,
        name: found.name,
        by,
        ...(away ? { owed: true } : {}),
        ...(reason ? { reason } : {}),
      });
      return undefined;
    }

    /** Someone jailed is put back if found outside it; one released while away is let out as they come back. */
    const strayed = (who: Being): boolean =>
      who.isPlayer && !who.isStaff && !inJail(who) && jailed()[who.serial] !== undefined;
    const keep = (who: Being): void => {
      if (strayed(who)) engine.teleport(who, cell(who));
    };
    // By a step, by magic or by staff: once whatever moved them has finished, they are taken back.
    onPlaced((who) => {
      if (strayed(who)) engine.later(0, () => !who.gone && keep(who));
    });
    onLogin((who) => {
      const release = owed()[who.serial];
      if (release) {
        const rest = { ...owed() };
        delete rest[who.serial];
        store.set('owed', rest);
        letOut(who, release.from);
      }
      keep(who);
    });
    /** Releases owed, but for characters deleted since. */
    const owedNow = (): Record<string, Jailing> =>
      Object.fromEntries(
        Object.entries(owed()).filter(([serial]) => engine.character(Number(serial)) !== undefined),
      );

    command('jail', {
      access: 'gm',
      usage: 'jail [<name> | release <name> | list]',
      help: 'sends a player to jail, where they cannot cast, fight or use skills; with release, lets them go back where they were',
      async run(by, args) {
        const word = args[0]?.toLowerCase();
        if (word === 'list') {
          const all = Object.entries(jailed());
          by.tell(
            all.length === 0
              ? 'Nobody is jailed.'
              : `Jailed: ${all.map(([, one]) => `${one.name} (by ${one.by})`).join(', ')}.`,
          );
          const waiting = Object.values(owedNow());
          if (waiting.length > 0)
            by.tell(
              `Released, to be let out as they log in: ${waiting.map((one) => `${one.name} (by ${one.by})`).join(', ')}.`,
            );
          return;
        }
        if (word === 'release') {
          const name = args.slice(1).join(' ').toLowerCase();
          const found = Object.entries(jailed()).find(([, one]) => one.name.toLowerCase() === name);
          if (!found) return by.tell(`Nobody called "${args.slice(1).join(' ')}" is jailed.`);
          const there = shard.being(Number(found[0]));
          const away = !there || there.gone;
          const problem = release(Number(found[0]), by.name);
          return by.tell(
            problem ??
              (away
                ? `${found[1].name} is released, and will be let out of the jail as they next log in.`
                : `${found[1].name} is released.`),
          );
        }
        let who = args.length > 0 ? shard.find(args.join(' ')) : undefined;
        if (args.length > 0 && !who)
          return by.tell(`Nobody called "${args.join(' ')}" is in the game.`);
        if (!who) {
          const picked = await by.pick('Whom do you wish to jail?');
          who = picked?.being;
          if (!who) return;
        }
        const problem = jail(who, by.name);
        by.tell(problem ?? `${who.name} is jailed.`);
      },
    });

    provide('jail', { inJail, jail, release, jailed, owed: owedNow } satisfies Jail);
  },
  'The jail: staff send players there, where they cannot cast, fight, use skills or gain in them, and let them go again.',
);
