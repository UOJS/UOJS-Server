import { system, type Being, type Creature, type Spot, type Thing } from '@uojs/server/scripting';
import {
  ALTARS,
  ALTAR_REACH,
  COOLDOWN,
  CRYSTAL_DROPS,
  DEADLINE,
  FELUCCA,
  HALF_FROM_PETS,
  MANA_TAINT,
  OPEN_TO_ALL,
  PULLS,
  TRAMMEL,
  WALLS,
  WALL_DOWN,
  type Altar,
} from './_data.ts';

/**
 * High Seas' revamped Shame (Publish 73, 17 November 2011), on Felucca and
 * Trammel. The dungeon's new creatures are their own scripts and its spawns
 * the world's (RevampedSpawns' Shame points from High Seas); what is here:
 *
 * - **Crystals of Shame.** "All the monsters within the dungeon have a
 *   chance to drop dungeon crystals" (_data.ts gives each kind's chance and
 *   how many), slain within Shame. A crystal used from the pack is spent for
 *   a point of the dungeon's ("Shame Dungeon Crystals may be consumed to
 *   increase player's Shame Dungeon Points", 1151634), which are kept with
 *   the character.
 * - **The Guardian's Altars** (1151636) of the first three levels: used
 *   from within three tiles by one with the points (10, 20 and 30), each
 *   calls its level's guardian, the quartz, flame or wind elemental (1151620,
 *   1151625), to be slain within an hour (else it is gone, 1151628). One at a
 *   time on each altar (1151621), and ten minutes' rest once one is slain
 *   (1151622); too few points, 1151623. Only its summoner, and what is
 *   theirs, may harm it (1151633) until the last ten minutes of the hour,
 *   when anyone may. Slain, it leaves three to five crystals, and on Felucca
 *   always (elsewhere half the time) its part of the Whetstone of
 *   Enervation: quartz grit, corrosive ash or a cursed oilstone. The flame
 *   and wind elementals the spawns raise are not guardians, and leave no
 *   part: only a crystal now and then, as "all the monsters within the
 *   dungeon" may.
 * - **The cave troll walls** ("You've got to pay the Troll Toll"): three
 *   walls, each kept by a cave troll on its far side. While the troll lives
 *   the wall stands, and only one who comes to it from the deeper side is let
 *   through (1072790); slain, the wall falls for two minutes, and then
 *   stands again with another troll.
 * - **The new creatures' ways**: the burning and crazed mages, and one time
 *   in ten the corrupted and vile ones, taint the mana of one who casts harm
 *   on them (1151482, 1151485): every second and a half a further 30 to 40 is
 *   drawn off, a tenth of it as harm (1151484, 1151481), until it lifts by
 *   chance (1151486, 1151483). The eternal gazer and the chaos and unbound
 *   energy vortices take half the harm of pets and summoned things, and the
 *   vortices drag one who strikes them from afar to their side, at most
 *   every thirty to sixty seconds.
 *
 * Its loot is the random item generator's (game/items/loot-revamp.ts), which High
 * Seas has everywhere.
 *
 * Staff place the altars and walls (`[shame`, POST /api/world/shame, the
 * panel's World tools); events `shame.summoned`, `.slain`, `.failed`,
 * `.crystals` and `.wall`. Offered as "shame".
 */

const FACETS = [FELUCCA, TRAMMEL] as const;
const SHAME = 'Shame';
const random = (n: number): number => Math.floor(Math.random() * n);
const between = (low: number, high: number): number => low + random(high - low + 1);

interface Placed {
  altars: Record<string, number>;
  walls: Record<string, number[]>;
}
interface Raised {
  guardian: number;
  summoner: number;
  deadline: number;
}

export interface Shame {
  /** A character's Shame dungeon points. */
  points(who: Being): number;
  addPoints(who: Being, amount: number): number;
  /** A crystal used from the pack. */
  useCrystal(crystal: Thing, by: Being): void;
  useAltar(altar: Thing, by: Being): void;
  /** A creature of Shame has died (its script calls this): its crystals, or a guardian's end. */
  died(self: Creature, corpse: Thing | undefined): void;
  place(): number;
  remove(): number;
  staff(action: string, options?: { level?: number; map?: number }): string | { error: string };
  status(): Record<string, unknown>;
}

export default system(
  'shame',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    every,
    onArrive,
    onDeath,
    forbid,
    adjust,
    nameAs,
    command,
  }) => {
    const hs = (): boolean => engine.era.atLeast('hs');
    const open = (map: number): boolean => engine.maps().some((one) => one.id === map && one.open);
    const feluccaRules = (map: number): boolean =>
      !(engine.maps().find((one) => one.id === map)?.trammelRules ?? false);
    const placed = (): Placed => store.get<Placed>('placed') ?? { altars: {}, walls: {} };
    const keyOf = (map: number, i: number): string => `${map}:${i}`;
    const isPlaced = (): boolean => store.get<Placed>('placed') !== undefined;

    // ---- points -----------------------------------------------------------------------------

    const points = (who: Being): number => {
      const kept = who.saved['shamePoints'];
      return typeof kept === 'number' && Number.isFinite(kept) ? kept : 0;
    };
    function addPoints(who: Being, amount: number): number {
      const total = Math.max(0, points(who) + amount);
      who.save('shamePoints', total);
      return total;
    }
    function useCrystal(crystal: Thing, by: Being): void {
      if (!hs()) return;
      if (!by.pack || !crystal.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
      const amount = crystal.amount;
      crystal.remove();
      const total = addPoints(by, amount);
      // You gain ~1_AMT~ dungeon points for ~2_NAME~. Your total is now ~3_TOTAL~.
      by.tellCliloc(1151634, undefined, { args: `${amount}\tShame\t${total}` });
      shard.emit('crystals', { ...engine.describe(by), amount, total });
    }

    // ---- the altars --------------------------------------------------------------------------

    /**
     * The guardian each altar has called, by its key; and when each may be called again. A guardian is saved,
     * and who called it and until when are written on it, so that after a restart it is known again, its hour
     * running on; when an altar may be called again is not kept.
     */
    const raised = new Map<string, Raised>();
    const nextSummon = new Map<string, number>();
    const altarOf = (key: string): Altar | undefined => ALTARS[Number(key.split(':')[1])];
    // A guardian is named so after its name.
    nameAs((who) =>
      !who.isPlayer && typeof who.data['shameAltar'] === 'string'
        ? { after: 'the guardian' }
        : undefined,
    );

    function useAltar(altar: Thing, by: Being): void {
      if (!hs() || by.dead) return;
      const key = altar.data['shameAltar'];
      const def = typeof key === 'string' ? altarOf(key) : undefined;
      const spot = altar.spot;
      if (!def || typeof key !== 'string' || !spot || by.distanceTo(spot) > ALTAR_REACH) return;
      const now = engine.now();
      if (points(by) < def.cost) return by.tellCliloc(1151623); // You are not yet worthy of challenging the champion.
      const up = raised.get(key);
      if (up && shard.being(up.guardian) && !shard.being(up.guardian)!.dead)
        return by.tellCliloc(1151621); // The champion for this dungeon level has already been summoned.
      if ((nextSummon.get(key) ?? 0) > now) return by.tellCliloc(1151622); // The champion has recently been defeated, and cannot be summoned again for a few minutes.
      const at = { map: altar.map ?? by.map, ...def.spawn };
      const guardian = engine.makeCreature(def.guardian, at, 8);
      if (!guardian) return;
      guardian.setHome(at, 8);
      guardian.data['shameAltar'] = key;
      guardian.data['shameSummoner'] = by.serial;
      guardian.data['shameDeadline'] = now + DEADLINE;
      raised.set(key, { guardian: guardian.serial, summoner: by.serial, deadline: now + DEADLINE });
      addPoints(by, -def.cost);
      by.tellCliloc(1151620); // The champion accepts your challenge. You have one hour to find and defeat him!
      by.tellCliloc(1151625, undefined, { args: String(def.cost) }); // Summoning the dungeon level's champion costs you ~1_COST~ Crystals of Shame.
      shard.emit('summoned', {
        ...engine.describe(by),
        level: def.level,
        guardian: def.guardian,
        map: at.map,
        x: at.x,
        y: at.y,
      });
    }

    // The hour runs out.
    every(1, () => {
      const now = engine.now();
      for (const [key, up] of raised) {
        const guardian = shard.being(up.guardian);
        if (!guardian || guardian.dead) {
          raised.delete(key);
          continue;
        }
        if (now < up.deadline) continue;
        raised.delete(key);
        engine.remove(guardian);
        nextSummon.set(key, now);
        shard.being(up.summoner)?.tellCliloc(1151628); // You failed to defeat the champion in time.
        shard.emit('failed', { level: altarOf(key)?.level, summoner: up.summoner });
      }
    });

    /** Whether someone (or what is theirs) may harm a guardian now. */
    function mayHarmGuardian(guardian: Being, from: Being): boolean {
      const key = guardian.data['shameAltar'];
      const up = typeof key === 'string' ? raised.get(key) : undefined;
      if (!up || up.guardian !== guardian.serial) return true;
      if (up.deadline - engine.now() < OPEN_TO_ALL) return true;
      const who = from.isPlayer ? from : from.master;
      return who?.serial === up.summoner;
    }

    // ---- deaths ------------------------------------------------------------------------------

    function died(self: Creature, corpse: Thing | undefined): void {
      if (!hs()) return;
      const key = self.data['shameAltar'];
      if (typeof key === 'string') {
        const def = altarOf(key);
        const up = raised.get(key);
        if (up?.guardian === self.serial) raised.delete(key);
        nextSummon.set(key, engine.now() + COOLDOWN);
        if (corpse && def) {
          corpse.add('shame crystal', between(3, 5));
          if (feluccaRules(self.map) || Math.random() < 0.5) corpse.add(def.part, 1);
        }
        shard.emit('slain', {
          level: def?.level,
          guardian: self.kind,
          map: self.map,
          x: self.x,
          y: self.y,
          summoner: up?.summoner,
        });
        return;
      }
      const drop = CRYSTAL_DROPS[self.kind];
      const spot = corpse?.spot;
      if (!drop || !corpse || !spot || !engine.inPlace(SHAME, spot)) return;
      if (Math.random() < drop[0]) corpse.add('shame crystal', drop[1]);
    }

    // ---- the walls ---------------------------------------------------------------------------

    /**
     * The troll of each wall, and until when a fallen wall lies down, by wall key. A troll is saved, its wall
     * written on it, and is known again after a restart; when a fallen wall stands again is kept in the store.
     */
    const trolls = new Map<string, number>();
    const downUntil = new Map<string, number>(
      Object.entries(store.get<Record<string, number>>('down') ?? {}),
    );
    const keepDown = (): void => {
      if (downUntil.size > 0) store.set('down', Object.fromEntries(downUntil));
      else store.delete('down');
    };

    function raiseWall(map: number, i: number): number[] {
      const wall = WALLS[i]!;
      return wall.pieces.flatMap(([x, y, z]) => {
        const piece = shard.create(wall.graphic, { map, x, y, z });
        if (!piece) return [];
        piece.setFixed(true);
        piece.set('shameWall', keyOf(map, i));
        return [piece.serial];
      });
    }
    const standing = (key: string): boolean =>
      (placed().walls[key] ?? []).some((serial) => shard.thing(serial)?.exists);

    function fall(key: string): void {
      const all = placed();
      for (const serial of all.walls[key] ?? []) shard.thing(serial)?.remove();
      all.walls[key] = [];
      store.set('placed', all);
      downUntil.set(key, engine.now() + WALL_DOWN);
      keepDown();
      const [map, i] = key.split(':').map(Number) as [number, number];
      shard.emit('wall', { map, wall: i + 1, down: true });
    }

    function stand(key: string): void {
      const [map, i] = key.split(':').map(Number) as [number, number];
      const all = placed();
      if (!(key in all.walls)) return;
      for (const serial of all.walls[key] ?? []) shard.thing(serial)?.remove();
      all.walls[key] = raiseWall(map, i);
      store.set('placed', all);
      if (downUntil.delete(key)) keepDown();
    }

    function spawnTroll(key: string): void {
      const [map, i] = key.split(':').map(Number) as [number, number];
      const at = { map, ...WALLS[i]!.troll };
      const troll = engine.makeCreature('cavetroll', at, 8);
      if (!troll) return;
      troll.setHome(at, 8);
      troll.data['shameWall'] = key;
      trolls.set(key, troll.serial);
    }

    // After a restart: each wall's troll and each altar's guardian known again by what is written on them (a
    // second for one taken away).
    for (const one of engine.creatures()) {
      if (one.dead) continue;
      const wall = one.data['shameWall'];
      if (typeof wall === 'string') {
        if (trolls.has(wall)) engine.remove(one);
        else trolls.set(wall, one.serial);
        continue;
      }
      const altar = one.data['shameAltar'];
      if (typeof altar !== 'string') continue;
      const summoner = one.data['shameSummoner'];
      const deadline = one.data['shameDeadline'];
      if (raised.has(altar)) engine.remove(one);
      else
        raised.set(altar, {
          guardian: one.serial,
          summoner: typeof summoner === 'number' ? summoner : 0,
          // One called before its hour was written on it has the hour from now.
          deadline: typeof deadline === 'number' ? deadline : engine.now() + DEADLINE,
        });
    }

    every(5, () => {
      if (!hs() || !isPlaced()) return;
      const now = engine.now();
      for (const key of Object.keys(placed().walls)) {
        const until = downUntil.get(key);
        if (until !== undefined) {
          if (now < until) continue;
          stand(key);
        } else if (!standing(key)) stand(key);
        const troll = shard.being(trolls.get(key) ?? 0);
        if (!troll || troll.dead) spawnTroll(key);
      }
    });

    onDeath((victim) => {
      const key = victim.data['shameWall'];
      if (typeof key !== 'string' || trolls.get(key) !== victim.serial) return;
      trolls.delete(key);
      fall(key);
    });

    /** The wall a tile is a piece of, standing, on its map. */
    function wallAt(spot: Spot): string | undefined {
      const map = spot.map ?? 0;
      for (const [i, wall] of WALLS.entries()) {
        const key = keyOf(map, i);
        if (!(key in placed().walls) || downUntil.has(key)) continue;
        if (wall.pieces.some(([x, y]) => x === spot.x && y === spot.y)) return key;
      }
      return undefined;
    }
    forbid('step', (who, to) =>
      hs() && wallAt({ ...to, map: to.map ?? who.map }) ? { quiet: true } : undefined,
    );
    forbid('creatureStep', (who, to) =>
      hs() && wallAt({ ...to, map: to.map ?? who.map }) ? true : undefined,
    );

    // One who comes to a standing wall from the deeper side is let through, alive or a ghost, and their pets with them.
    onArrive((who) => {
      if (!who.isPlayer || !hs() || !isPlaced()) return;
      for (const [i, wall] of WALLS.entries()) {
        const key = keyOf(who.map, i);
        if (!(key in placed().walls) || downUntil.has(key)) continue;
        const way = wall.through.find(([from]) => from[0] === who.x && from[1] === who.y);
        if (!way) continue;
        const [, to] = way;
        who.tellCliloc(1072790); // The wall becomes transparent, and you push your way through it.
        const from = { map: who.map, x: who.x, y: who.y, z: who.z };
        if (engine.teleport(who, { map: who.map, x: to[0], y: to[1], z: to[2] }))
          use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(who, from);
        return;
      }
    });

    // ---- the creatures' ways -----------------------------------------------------------------

    /** Whose mana is tainted now, by serial, with the mage that tainted it. */
    const tainted = new Map<number, number>();
    function taint(who: Being, mage: Being): void {
      if (tainted.has(who.serial)) return;
      tainted.set(who.serial, mage.serial);
      who.tellCliloc(1151482); // Your mana has been tainted!
      who.tellCliloc(1151485); // Your mana is being diverted.
      const sap = (): void => {
        if (tainted.get(who.serial) !== mage.serial) return;
        const source = shard.being(mage.serial);
        if (who.gone || who.dead || !source || source.dead) return lift(who);
        who.tellCliloc(1151484); // You feel extra mana being drawn from you.
        who.tellCliloc(1151481); // Channeling the corrupted mana has damaged you!
        const drawn = Math.min(who.mana, between(30, 40));
        who.setMana(who.mana - drawn);
        who.damage(Math.max(1, Math.trunc(drawn / 10)), source);
        if (Math.random() < 0.5) return lift(who);
        engine.later(1.5, sap);
      };
      engine.later(1.5, sap);
    }
    function lift(who: Being): void {
      if (!tainted.delete(who.serial) || who.gone) return;
      who.tellCliloc(1151486); // Your mana is no longer being diverted.
      who.tellCliloc(1151483); // Your mana is no longer corrupted.
    }
    adjust('spellDamage', (caster, target) => {
      const chance = MANA_TAINT[target.kind];
      if (!hs() || chance === undefined || target.isPlayer || caster.is(target)) return;
      if (!tainted.has(caster.serial) && Math.random() < chance) taint(caster, target);
    });

    adjust('harm', (target, from, damage) => {
      if (!hs() || target.isPlayer || !from) return;
      if (typeof target.data['shameAltar'] === 'string' && !mayHarmGuardian(target, from)) {
        if (from.isPlayer && (target as Creature).ready(`shame warned ${from.serial}`, 5))
          from.tellCliloc(1151633); // You did not summon this champion, so you may not attack it at this time.
        return 0;
      }
      if (!HALF_FROM_PETS.has(target.kind)) return;
      if (
        PULLS.has(target.kind) &&
        from.distanceTo(target) > 1 &&
        (target as Creature).ready('pull', between(30, 60))
      )
        pull(target, from);
      if (!from.isPlayer && (from.summoned || from.masterSerial !== undefined))
        return Math.trunc(damage / 2);
    });
    function pull(vortex: Being, who: Being): void {
      for (let tries = 0; tries < 25; tries++) {
        const [x, y] = [vortex.x + between(-1, 1), vortex.y + between(-1, 1)];
        if (x === vortex.x && y === vortex.y) continue;
        const z = engine.standableZ({ map: vortex.map, x, y });
        if (z === undefined) continue;
        engine.sparkle({ map: who.map, x: who.x, y: who.y, z: who.z }, 0x3728, 0x1fe);
        engine.teleport(who, { map: vortex.map, x, y, z });
        return;
      }
    }

    // ---- staff --------------------------------------------------------------------------------

    function place(): number {
      if (!hs()) return 0;
      const all = placed();
      let made = 0;
      for (const map of FACETS) {
        if (!open(map)) continue;
        for (const [i, def] of ALTARS.entries()) {
          const key = keyOf(map, i);
          if (shard.thing(all.altars[key] ?? 0)?.exists) continue;
          const altar = shard.create('guardians altar', { map, ...def.at });
          if (!altar) continue;
          altar.setFixed(true);
          altar.set('shameAltar', key);
          all.altars[key] = altar.serial;
          made++;
        }
        for (const i of WALLS.keys()) {
          const key = keyOf(map, i);
          if (key in all.walls && (all.walls[key] ?? []).some((s) => shard.thing(s)?.exists))
            continue;
          all.walls[key] = raiseWall(map, i);
          made++;
        }
      }
      store.set('placed', all);
      return made;
    }

    function remove(): number {
      const all = store.get<Placed>('placed');
      if (!all) return 0;
      let taken = 0;
      for (const serial of Object.values(all.altars)) {
        shard.thing(serial)?.remove();
        taken++;
      }
      for (const pieces of Object.values(all.walls)) {
        for (const serial of pieces) shard.thing(serial)?.remove();
        taken++;
      }
      for (const [, serial] of trolls) {
        const troll = shard.being(serial);
        if (troll && !troll.isPlayer) engine.remove(troll);
      }
      for (const [, up] of raised) {
        const guardian = shard.being(up.guardian);
        if (guardian && !guardian.isPlayer) engine.remove(guardian);
      }
      trolls.clear();
      raised.clear();
      downUntil.clear();
      keepDown();
      nextSummon.clear();
      store.delete('placed');
      return taken;
    }

    function staff(
      action: string,
      options: { level?: number; map?: number } = {},
    ): string | { error: string } {
      if (action === 'place') {
        const made = place();
        return made > 0
          ? `Placed ${made} of Shame's altars and walls.`
          : "Shame's altars and walls stand already, or Felucca and Trammel are not open.";
      }
      if (action === 'remove') return `Took away ${remove()} of Shame's altars and walls.`;
      if (action === 'reset') {
        let reset = 0;
        for (const [key, up] of [...raised]) {
          const [map, i] = key.split(':').map(Number) as [number, number];
          if (options.map !== undefined && options.map !== map) continue;
          if (options.level !== undefined && ALTARS[i]?.level !== options.level) continue;
          const guardian = shard.being(up.guardian);
          if (guardian && !guardian.isPlayer) engine.remove(guardian);
          raised.delete(key);
          reset++;
        }
        for (const key of [...nextSummon.keys()]) {
          const [map, i] = key.split(':').map(Number) as [number, number];
          if (options.map !== undefined && options.map !== map) continue;
          if (options.level !== undefined && ALTARS[i]?.level !== options.level) continue;
          nextSummon.delete(key);
        }
        return `Readied Shame's altars (${reset} guardian${reset === 1 ? '' : 's'} sent away).`;
      }
      if (action === 'raise-walls') {
        for (const key of Object.keys(placed().walls)) stand(key);
        return "Shame's walls stand again.";
      }
      return { error: 'Do: place, remove, reset or raise-walls.' };
    }

    function status(): Record<string, unknown> {
      const all = store.get<Placed>('placed');
      const now = engine.now();
      return {
        placed: all !== undefined,
        altars: FACETS.flatMap((map) =>
          ALTARS.map((def, i) => {
            const key = keyOf(map, i);
            const up = raised.get(key);
            const guardian = up ? shard.being(up.guardian) : undefined;
            const wait = Math.max(0, (nextSummon.get(key) ?? 0) - now);
            return {
              map,
              level: def.level,
              guardian: def.guardian,
              cost: def.cost,
              placed: all !== undefined && shard.thing(all.altars[key] ?? 0)?.exists === true,
              state: guardian && !guardian.dead ? 'raised' : wait > 0 ? 'resting' : 'ready',
              summoner: up ? (shard.nameOf(up.summoner) ?? up.summoner) : null,
              minutesLeft: up ? Math.max(0, Math.ceil((up.deadline - now) / 60)) : null,
              restSeconds: wait,
            };
          }),
        ),
        walls: FACETS.flatMap((map) =>
          WALLS.map((_, i) => {
            const key = keyOf(map, i);
            const troll = shard.being(trolls.get(key) ?? 0);
            return {
              map,
              wall: i + 1,
              placed: all !== undefined && key in all.walls,
              standing: all !== undefined && !downUntil.has(key) && standing(key),
              troll: troll !== undefined && !troll.dead,
              downSeconds: Math.max(0, Math.ceil((downUntil.get(key) ?? 0) - now)),
            };
          }),
        ),
        tainted: tainted.size,
      };
    }

    command('shame', {
      access: 'admin',
      usage: 'shame [place | remove | reset | raise-walls | status | points <amount>]',
      help: "places Shame's Guardian's Altars and cave troll walls on Felucca and Trammel; remove takes them away, reset readies the altars",
      run(by, args) {
        const action = args[0] ?? 'place';
        if (action === 'status') return by.tell(JSON.stringify(status()));
        if (action === 'points') {
          const amount = Number(args[1] ?? 0);
          if (!Number.isFinite(amount)) return by.tell('Give a number of points.');
          return by.tell(`Your Shame points are now ${addPoints(by, Math.trunc(amount))}.`);
        }
        const said = staff(action);
        by.tell(typeof said === 'string' ? said : said.error);
      },
    });

    provide('shame', {
      points,
      addPoints,
      useCrystal,
      useAltar,
      died,
      place,
      remove,
      staff,
      status,
    } satisfies Shame);
  },
  {
    since: 'hs',
    about:
      "High Seas' revamped Shame (Publish 73): crystals of Shame and their points, the Guardian's Altars and their guardians, the cave troll walls, and its new creatures' ways.",
  },
);
