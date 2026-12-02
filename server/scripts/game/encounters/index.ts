import {
  system,
  untilScriptsRead,
  type Being,
  type Creature,
  type ResistKind,
} from '@uojs/server/scripting';
import { play, telegraph as warnThen } from '../_fx/index.ts';
import './_definitions.ts';
import {
  allEncounters,
  encounterOf,
  type Credit,
  type Encounter,
  type EncounterContext,
  type Encounters,
  type FightView,
} from './_api.ts';

/**
 * Runs the encounters scripts name (`_api.ts`) for every creature given one:
 * its phases, its abilities by their times, its enraging, who did how much
 * harm, its adds, and its leash (no foe near for a while, it is put back
 * whole). Kept over a restart: which creatures have which encounter. The
 * bosses are saved as they stood, but their fights begin afresh, as a restart
 * keeps no fight; their adds are of the fight, and are not saved.
 *
 * Staff see each fight on the panel's World page and in the API, and in the
 * game with "[encounter": give a creature an encounter, reset one, move it to
 * a phase, or have it use an ability.
 */

const TICK = 0.5;

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

interface Fight {
  creature: Creature;
  encounter: Encounter;
  phaseNumber: number;
  /** When it began, by the game's clock; null before. */
  began: number | null;
  /** When a foe was last within its range. */
  lastFoeAt: number;
  enraged: boolean;
  credit: Map<number, { name: string; damage: number }>;
  adds: Set<number>;
  /** When each ability may next be used, in seconds into the fight. */
  next: Map<string, number>;
  data: Record<string, unknown>;
}

export default system(
  'encounters',
  ({ engine, shard, store, every, adjust, onDeath, provide, command, use }) => {
    const fights = new Map<number, Fight>();
    const combat = () => use<Combat>('combat');
    const kept = (): Record<string, string> => store.get<Record<string, string>>('attached') ?? {};
    const keep = (serial: number, name: string | undefined): void => {
      const all = { ...kept() };
      if (name === undefined) delete all[String(serial)];
      else all[String(serial)] = name;
      store.set('attached', all);
    };

    const rangeOf = (fight: Fight): number => fight.encounter.range ?? 18;
    const secondsOf = (fight: Fight): number =>
      fight.began === null ? 0 : engine.now() - fight.began;
    const healthOf = (c: Creature): number => (c.hitsMax > 0 ? c.hits / c.hitsMax : 0);
    const draw = (every: number | readonly [number, number]): number =>
      typeof every === 'number' ? every : every[0] + Math.random() * (every[1] - every[0]);

    /** Those it is fighting: players and their pets, alive, not staff, not itself. */
    const isFoe = (self: Creature, who: Being): boolean =>
      !who.is(self) && !who.dead && !who.isStaff && (who.isPlayer || who.master?.isPlayer === true);
    const foesOf = (fight: Fight, range = rangeOf(fight)): Being[] =>
      fight.creature.nearby(range).filter((who) => isFoe(fight.creature, who));

    function context(fight: Fight): EncounterContext {
      const self = fight.creature;
      return {
        self,
        engine,
        encounter: fight.encounter,
        phase: fight.encounter.phases[fight.phaseNumber]!.name,
        phaseNumber: fight.phaseNumber,
        health: healthOf(self),
        seconds: secondsOf(fight),
        enraged: fight.enraged,
        data: fight.data,
        foes: (range) => foesOf(fight, range),
        nearestFoe: (range) =>
          foesOf(fight, range).sort((a, b) => self.distanceTo(a) - self.distanceTo(b))[0],
        randomFoe: (range) => {
          const all = foesOf(fight, range);
          return all[Math.floor(Math.random() * all.length)];
        },
        harm(target, amount, kinds = { physical: 100 }) {
          if (target.dead || target.gone) return;
          engine.harmed(self, target);
          const fightRules = combat();
          if (fightRules) fightRules.harm(target, Math.round(amount), kinds, self);
          else target.damage(Math.round(amount), self);
        },
        heal(amount) {
          self.setHits(Math.min(self.hitsMax, self.hits + Math.round(amount)));
        },
        say(words, hue) {
          self.say(words, hue);
        },
        add(kind, count = 1, at) {
          const made: Creature[] = [];
          for (let i = 0; i < Math.max(1, count); i++) {
            const spot = at ?? {
              map: self.map,
              x: self.x + Math.round(Math.random() * 4 - 2),
              y: self.y + Math.round(Math.random() * 4 - 2),
            };
            // Of the fight, which a restart does not keep: not saved.
            const one = shard.spawn(kind, spot, { passing: true });
            if (!one) continue;
            fight.adds.add(one.serial);
            const foe = foesOf(fight)[0];
            if (foe) one.attack(foe);
            made.push(one);
          }
          return made;
        },
        adds: () =>
          [...fight.adds].flatMap((serial) => {
            const one = shard.being(serial) as Creature | undefined;
            return one && !one.gone && !one.dead ? [one] : [];
          }),
        play: (fx, at, options) => play(engine, fx, at ?? self, options ?? {}),
        telegraph(shape, strike, options) {
          return play(
            engine,
            warnThen(shape, strike, { seconds: options.seconds ?? 1.5 }),
            options.at ?? self,
            {
              ...(options.facing !== undefined ? { facing: options.facing } : {}),
              ...(options.onTile ? { onTile: (spot) => options.onTile!(spot) } : {}),
            },
          );
        },
        facingTo(to) {
          const dx = to.x - self.x;
          const dy = to.y - self.y;
          if (dx === 0 && dy === 0) return self.facing & 7;
          return (((Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) %
            8) as number;
        },
        toPhase(name) {
          moveTo(fight, name);
        },
      };
    }

    const say = (fight: Fight, what: string, data: Record<string, unknown> = {}): void =>
      engine.announce(`encounter.${what}`, {
        serial: fight.creature.serial,
        name: fight.creature.name,
        encounter: fight.encounter.name,
        ...data,
      });

    function moveTo(fight: Fight, name?: string): string | undefined {
      const phases = fight.encounter.phases;
      const to =
        name === undefined
          ? fight.phaseNumber + 1
          : phases.findIndex((one) => one.name.toLowerCase() === name.toLowerCase());
      if (to < 0) return `${fight.encounter.name} has no phase called ${name}.`;
      if (to >= phases.length) return `${fight.encounter.name} is in its last phase.`;
      fight.phaseNumber = to;
      say(fight, 'phase', { phase: phases[to]!.name, phaseNumber: to });
      engine.attempt(`encounters: ${fight.encounter.name} phase ${phases[to]!.name}`, () => {
        phases[to]!.onEnter?.(context(fight));
      });
      return undefined;
    }

    function clearAdds(fight: Fight): void {
      for (const serial of fight.adds) {
        const one = shard.being(serial) as Creature | undefined;
        if (one && !one.gone && !one.dead) one.remove();
      }
      fight.adds.clear();
    }

    function fresh(creature: Creature, encounter: Encounter): Fight {
      return {
        creature,
        encounter,
        phaseNumber: 0,
        began: null,
        lastFoeAt: engine.now(),
        enraged: false,
        credit: new Map(),
        adds: new Set(),
        next: new Map(),
        data: encounter.data ? encounter.data() : {},
      };
    }

    function start(fight: Fight): void {
      fight.began = engine.now();
      fight.lastFoeAt = engine.now();
      for (const ability of fight.encounter.abilities)
        fight.next.set(ability.name, ability.first ?? draw(ability.every));
      say(fight, 'started', { foes: foesOf(fight).map((who) => who.serial) });
      engine.attempt(`encounters: ${fight.encounter.name} onStart`, () => {
        fight.encounter.onStart?.(context(fight));
      });
    }

    function reset(fight: Fight, why: string): void {
      const self = fight.creature;
      clearAdds(fight);
      const encounter = fight.encounter;
      const after = fresh(self, encounter);
      fights.set(self.serial, after);
      if (!self.gone && !self.dead) {
        self.stopFighting();
        self.setHits(self.hitsMax);
      }
      say(fight, 'reset', { why });
      engine.attempt(`encounters: ${encounter.name} onReset`, () => {
        encounter.onReset?.(context(after));
      });
    }

    const creditOf = (fight: Fight): Credit[] => {
      const total = [...fight.credit.values()].reduce((sum, one) => sum + one.damage, 0);
      return [...fight.credit.entries()]
        .map(([serial, one]) => ({
          serial,
          name: one.name,
          damage: Math.round(one.damage),
          share: total > 0 ? one.damage / total : 0,
        }))
        .sort((a, b) => b.damage - a.damage);
    };

    function viewOf(fight: Fight): FightView {
      const c = fight.creature;
      return {
        serial: c.serial,
        name: c.name,
        encounter: fight.encounter.name,
        map: c.map,
        x: c.x,
        y: c.y,
        phase: fight.encounter.phases[fight.phaseNumber]!.name,
        phaseNumber: fight.phaseNumber,
        phases: fight.encounter.phases.length,
        health: healthOf(c),
        seconds: fight.began === null ? null : Math.round(secondsOf(fight)),
        enraged: fight.enraged,
        foes: c.gone ? 0 : foesOf(fight).length,
        adds: fight.adds.size,
        credit: creditOf(fight).slice(0, 10),
      };
    }

    function attach(creature: Creature, name: string): string | undefined {
      const encounter = encounterOf(name);
      if (!encounter) return `There is no encounter called ${name}.`;
      if (creature.isPlayer) return 'Only a creature may have an encounter.';
      if (creature.dead || creature.gone) return 'It is not alive.';
      const before = fights.get(creature.serial);
      if (before) clearAdds(before);
      fights.set(creature.serial, fresh(creature, encounter));
      keep(creature.serial, encounter.name);
      return undefined;
    }

    // Bosses given encounters before a restart (or a reading), still in the world: theirs again, from the start.
    for (const [serial, name] of Object.entries(kept())) {
      const creature = shard.being(Number(serial)) as Creature | undefined;
      if (!creature || creature.dead || creature.gone || !encounterOf(name))
        keep(Number(serial), undefined);
      else fights.set(creature.serial, fresh(creature, encounterOf(name)!));
    }

    // Who did how much harm to it (the blow that slays it too, which `onHurt` is not told of); and harm to it begins its fight.
    // Enraged, it harms the more.
    adjust('harm', (target, from, damage) => {
      const fight = fights.get(target.serial);
      if (fight && from) {
        const doer = from.isPlayer ? from : from.master?.isPlayer ? from.master : undefined;
        if (doer) {
          const had = fight.credit.get(doer.serial);
          const landed = Math.max(0, Math.min(damage, target.hits));
          fight.credit.set(doer.serial, { name: doer.name, damage: (had?.damage ?? 0) + landed });
          if (fight.began === null) start(fight);
        }
      }
      const by = from ? fights.get(from.serial) : undefined;
      if (!by?.enraged) return damage;
      return Math.round(damage * (by.encounter.enrage?.harm ?? 1.5));
    });
    // Slain: its reward to whoever did the harm, its adds gone.
    onDeath((victim) => {
      const fight = fights.get(victim.serial);
      if (!fight) return;
      fights.delete(victim.serial);
      keep(victim.serial, undefined);
      const credit = creditOf(fight);
      engine.attempt(`encounters: ${fight.encounter.name} onDeath`, () => {
        fight.encounter.onDeath?.(context(fight), credit);
      });
      clearAdds(fight);
      say(fight, 'won', { seconds: Math.round(secondsOf(fight)), credit: credit.slice(0, 10) });
    });

    every(TICK, () => {
      const now = engine.now();
      for (const fight of [...fights.values()]) {
        const self = fight.creature;
        if (self.gone || self.dead) {
          if (!self.dead) {
            clearAdds(fight);
            fights.delete(self.serial);
            keep(self.serial, undefined);
          }
          continue;
        }
        const foes = foesOf(fight);
        if (foes.length > 0) fight.lastFoeAt = now;
        // Not begun: it begins as it is set on someone in its range.
        if (fight.began === null) {
          if (self.target && foes.some((who) => who.is(self.target!))) start(fight);
          continue;
        }
        // Left: put back whole.
        const leash = fight.encounter.leash ?? 15;
        if (leash !== false && now - fight.lastFoeAt >= leash) {
          reset(fight, 'left');
          continue;
        }
        const ctx = () => context(fight);
        // Its phases, as their times come: a great blow past more than one goes through each.
        for (let guard = 0; guard < fight.encounter.phases.length; guard++) {
          const phase = fight.encounter.phases[fight.phaseNumber]!;
          const until = phase.until;
          if (!until || fight.phaseNumber >= fight.encounter.phases.length - 1) break;
          const due =
            (until.health !== undefined && healthOf(self) <= until.health) ||
            (until.seconds !== undefined && secondsOf(fight) >= until.seconds) ||
            (until.when?.(ctx()) ?? false);
          if (!due) break;
          moveTo(fight);
        }
        // Enraged, past its time.
        const enrage = fight.encounter.enrage;
        if (enrage && !fight.enraged && secondsOf(fight) >= enrage.after) {
          fight.enraged = true;
          say(fight, 'enraged', {});
          engine.attempt(`encounters: ${fight.encounter.name} onEnrage`, () => {
            enrage.onEnrage?.(ctx());
          });
        }
        // One ability a moment: the first whose time has come.
        const phaseName = fight.encounter.phases[fight.phaseNumber]!.name;
        const seconds = secondsOf(fight);
        for (const ability of fight.encounter.abilities) {
          if (ability.phases && !ability.phases.includes(phaseName)) continue;
          if (seconds < (fight.next.get(ability.name) ?? 0)) continue;
          if (ability.range !== undefined && foesOf(fight, ability.range).length === 0) continue;
          const c = ctx();
          if (ability.when && !ability.when(c)) continue;
          fight.next.set(ability.name, seconds + draw(ability.every));
          engine.attempt(`encounters: ${fight.encounter.name} ${ability.name}`, () => {
            ability.run(c);
          });
          break;
        }
        engine.attempt(`encounters: ${fight.encounter.name} onThink`, () => {
          fight.encounter.onThink?.(ctx());
        });
      }
    });

    // Read again: the fights' adds go; the bosses keep their encounters, which begin afresh.
    untilScriptsRead(() => {
      for (const fight of fights.values()) clearAdds(fight);
    });

    const service: Encounters = {
      list: () =>
        allEncounters().map((one) => ({
          name: one.name,
          phases: one.phases.map((phase) => ({
            name: phase.name,
            until: phase.until
              ? {
                  ...(phase.until.health !== undefined ? { health: phase.until.health } : {}),
                  ...(phase.until.seconds !== undefined ? { seconds: phase.until.seconds } : {}),
                  ...(phase.until.when ? { scripted: true } : {}),
                }
              : null,
          })),
          abilities: one.abilities.map((ability) => ({
            name: ability.name,
            every: ability.every,
            phases: ability.phases ?? null,
            range: ability.range ?? null,
          })),
          range: one.range ?? 18,
          leash: one.leash === false ? null : (one.leash ?? 15),
          enrage: one.enrage ? { after: one.enrage.after, harm: one.enrage.harm ?? 1.5 } : null,
          made: one.definition !== undefined,
          file: one.file ?? null,
        })),
      attach,
      detach(creature) {
        const serial = typeof creature === 'number' ? creature : creature.serial;
        const fight = fights.get(serial);
        if (!fight) return false;
        clearAdds(fight);
        fights.delete(serial);
        keep(serial, undefined);
        return true;
      },
      fights: () => [...fights.values()].map(viewOf),
      fight: (serial) => {
        const fight = fights.get(serial);
        return fight ? viewOf(fight) : undefined;
      },
      reset(serial) {
        const fight = fights.get(serial);
        if (!fight) return false;
        reset(fight, 'staff');
        return true;
      },
      toPhase(serial, phase) {
        const fight = fights.get(serial);
        if (!fight) return 'That creature has no encounter.';
        if (fight.began === null) start(fight);
        return moveTo(fight, phase);
      },
      use(serial, name) {
        const fight = fights.get(serial);
        if (!fight) return 'That creature has no encounter.';
        const ability = fight.encounter.abilities.find(
          (one) => one.name.toLowerCase() === name.toLowerCase(),
        );
        if (!ability) return `${fight.encounter.name} has no ability called ${name}.`;
        if (fight.began === null) start(fight);
        try {
          ability.run(context(fight));
        } catch (error) {
          return `It went wrong: ${error instanceof Error ? error.message : String(error)}`;
        }
        return undefined;
      },
    };
    provide<Encounters>('encounters', service);

    command('encounter', {
      access: 'gm',
      usage: 'encounter list | give <name> | reset | phase [name] | use <ability> | take',
      help: 'gives a creature you click an encounter, or works the one it has: reset it, move it to a phase, have it use an ability, or take it away',
      run(by, args) {
        const what = args[0]?.toLowerCase() ?? 'list';
        const rest = args.slice(1).join(' ');
        if (what === 'list') {
          const names = allEncounters().map((one) => one.name);
          by.tell(names.length > 0 ? `Encounters: ${names.join(', ')}` : 'No encounter is named.');
          for (const fight of service.fights())
            by.tell(
              `${fight.name} (${fight.serial}): ${fight.encounter}, ${fight.phase}, ${Math.round(fight.health * 100)}%${fight.seconds !== null ? `, ${fight.seconds}s in` : ', waiting'}`,
            );
          return;
        }
        by.pickThen((picked) => {
          const creature = picked?.being as Creature | undefined;
          if (!creature || creature.isPlayer) return by.tell('That is not a creature.');
          const said =
            what === 'give'
              ? attach(creature, rest)
              : what === 'reset'
                ? service.reset(creature.serial)
                  ? undefined
                  : 'It has no encounter.'
                : what === 'phase'
                  ? service.toPhase(creature.serial, rest || undefined)
                  : what === 'use'
                    ? service.use(creature.serial, rest)
                    : what === 'take'
                      ? service.detach(creature)
                        ? undefined
                        : 'It has no encounter.'
                      : 'Say list, give, reset, phase, use or take.';
          by.tell(said ?? 'Done.');
        }, 'Which creature?');
      },
    });
  },
  'Encounters: bosses fought in phases, with abilities warned of before they strike, adds, enraging and a leash.',
);
