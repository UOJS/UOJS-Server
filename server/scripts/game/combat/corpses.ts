import { client, system, type Being, type Thing } from '@uojs/server/scripting';

/**
 * What becomes of the dead.
 *
 * A player who dies leaves a corpse where they fell. What they wore and
 * carried goes into it; the pack itself and their hair stay with the ghost,
 * and the bank is untouched. The corpse lies for seven minutes, is bones for
 * seven more, and then it and whatever is still in it are gone. Anyone
 * within reach may open it and take from it; whether that is a crime is the
 * law's to say (game/law/crime.ts), from what is noted here of who the dead were.
 *
 * What is ours:
 * - A player's corpse is saved, with what was worn on it, because it holds a
 *   player's belongings: a restart must not destroy them or reset the clock.
 *   When it died is kept as a time of day, so the clock runs on while the
 *   server is down. (A creature's corpse is saved too, and goes by the game's clock: combat.ts.)
 * - Staff keep everything when they die.
 *
 * From Age of Shadows on: what was in the pack lies in the
 * corpse where it lay in the pack, and the owner, alive and within two
 * paces, gets everything back by double-clicking their corpse: what they
 * wore is put back on and the rest goes back in the pack where it was. If it
 * all fits the corpse is left as bones; if not, the rest stays in it. A robe
 * worn since rising goes into the pack to make way for what was worn before.
 *
 * Before Samurai Empire a creature's corpse is for two minutes that of those
 * who earned it. From Renaissance (Publish 5, 27 April 2000) they are the
 * player who did the most of its harm and whoever did three tenths as much (a
 * pet's is its master's, the first to strike counts a quarter more); in the
 * Second Age, all who harmed it. Their parties and guilds have it with them.
 * To anyone else, under Trammel's rules it neither opens nor gives anything up
 * (Publish 6); elsewhere its name is blue, they are warned as they open it, and
 * taking from it is a crime. After that it is anyone's, as is one no player
 * harmed.
 *
 * From Samurai Empire on a creature's corpse is
 * "instanced" for three minutes: what it carried is shared out among those
 * with the right to loot it (its master, if it had one, and the players who
 * did the most of its harm: a pet's is its master's, the first to strike
 * counts a quarter more, and a share is earned by doing a half, a quarter,
 * an eighth or a sixteenth of what the most did, the more hit points it had
 * the less), each seeing only their own share and their party's. Piles are
 * split evenly where there are enough to go round; the rest is dealt out one
 * by one in turn. What is carved from it in that time is the carver's. After
 * three minutes everyone sees everything. The bonus goes to the first of
 * them to begin striking.
 */
/** The nine heaps of bones a corpse may become. */
const FIRST_BONES = 0x0eca;
const BONES_KINDS = 9;
const DEATH_SHROUD = 0x204e;
const ROBE = 0x1f03;
const DEATH_ROBE_HUE = 2301;
const { layers } = client;
/** The client's number for an enemy, whose name is orange. */
const ORANGE = 5;
/** Where the box of a secure trade hangs on its owner (src/world/secure-trade.ts). */
const TRADE_BOX_LAYER = 0x40;
const SOUND_GATHER = 0x3e3;
/** "You quickly gather all of your belongings." / "You gather some of your belongings. The rest remain on the corpse." */
const GATHERED_ALL = 1062471;
const GATHERED_SOME = 1062472;

export default system(
  'corpses',
  ({ engine, shard, settings, provide, after, every, use, onHurt, onDeath, onHandle, forbid }) => {
    const mine = settings({
      corpseMinutes: {
        label: "How long a player's corpse lies before it is bones",
        type: 'number',
        default: 7,
        min: 1,
        max: 1440,
        unit: 'minutes',
      },
      bonesMinutes: {
        label: 'How long the bones lie before they are gone',
        help: 'With whatever is still among them.',
        type: 'number',
        default: 7,
        min: 1,
        max: 1440,
        unit: 'minutes',
      },
    });

    /** Sets the corpse's next change. A negative delay means it is already overdue by that much, as after a restart. */
    const arm = (corpse: Thing, seconds: number): void => {
      // Only the last clock set for a corpse counts: bones made early leave the flesh's clock with nothing to do.
      const clock = Symbol();
      armed.set(corpse.serial, clock);
      after(Math.max(0, seconds), () => {
        if (armed.get(corpse.serial) !== clock) return;
        armed.delete(corpse.serial);
        due(corpse, Math.max(0, -seconds));
      });
    };
    /** The clock that counts for each corpse, by its serial. */
    const armed = new Map<number, symbol>();

    /** Where a corpse keeps the time of day it became bones (milliseconds since 1970), so the bones' own time runs from then. */
    const BONES_AT = 'bones at';
    /** Seconds until a corpse's bones are due to go: from when it became bones, or from when it would have as flesh. */
    function bonesLeft(corpse: Thing, died: number): number {
      const at = corpse.data[BONES_AT];
      const from = typeof at === 'number' ? at : died + mine.corpseMinutes * 60_000;
      return (from - Date.now()) / 1000 + mine.bonesMinutes * 60;
    }
    /** Turns a corpse to bones now, and starts the bones' own time. `late` is how long it was overdue as flesh, which is spent as bones. */
    function toBones(corpse: Thing, late = 0): void {
      engine.turnToBones(corpse, FIRST_BONES + Math.floor(Math.random() * BONES_KINDS));
      corpse.set(BONES_AT, Date.now() - late * 1000);
      arm(corpse, mine.bonesMinutes * 60 - late);
    }

    /** A corpse's time is up: flesh becomes bones, and bones are gone with whatever nobody came back for. */
    function due(corpse: Thing, late: number): void {
      const kept = engine.corpseOf(corpse);
      // Looted clean and deleted by staff, or cleared: there is nothing left to do.
      if (!kept || !corpse.exists || !corpse.spot) return;
      if (!kept.bones) return toBones(corpse, late);
      corpse.remove();
    }

    const cursed = (thing: Thing): boolean => thing.data['cursed'] === true;

    /**
     * Death ends a secure trade: what the dying offered is still theirs, and comes back to their
     * pack before anything else is done, to go with the rest of it; what the pack will not hold by
     * then lies at their feet. The trade itself is closed when it is next looked at, which gives
     * the other back their own (src/world/secure-trade.ts: a dead trader's tick is never taken).
     */
    function takeBackOffered(victim: Being): void {
      const pack = victim.pack;
      for (const { thing: box, layer } of victim.worn()) {
        if (layer !== TRADE_BOX_LAYER) continue;
        for (const offered of box.contents()) {
          if (pack?.canHold(offered) || (pack && victim.isStaff)) victim.stow(offered);
          else offered.place({ map: victim.map, x: victim.x, y: victim.y, z: victim.z });
        }
      }
    }

    /** Lays out the body of a player who has just died and moves their belongings into it, all but what is blessed (a decoded treasure map, from Age of Shadows on) and what insurance keeps with them (game/economy/insurance.ts); what is cursed goes to the body even from the young. */
    function layOut(victim: Being, killer?: Being): Thing {
      takeBackOffered(victim);
      const take: Thing[] = [];
      const insurance = use<{ keeps(victim: Being, thing: Thing, killer?: Being): boolean }>(
        'insurance',
      );
      const kept = new Set<number>();
      // The young keep all they carry: what they wore goes into their pack (game/social/young.ts).
      const young = use<{ isYoung(who: Being): boolean }>('young')?.isYoung(victim) === true;
      if (!victim.isStaff) {
        // What is insured or blessed in a bag in the pack, however deep, comes out onto the pack
        // first, so the bag goes to the body without it (game/economy/insurance.ts).
        use<{ gather(victim: Being): void }>('insurance')?.gather(victim);
        for (const { thing, layer } of victim.worn()) {
          if (
            layer === layers.hair ||
            layer === layers.facialHair ||
            layer === layers.backpack ||
            layer > layers.lastWorn
          )
            continue;
          // What insurance keeps goes into the backpack, off the body.
          if (
            ((young || thing.data['blessed'] === true) && !cursed(thing)) ||
            insurance?.keeps(victim, thing, killer)
          ) {
            kept.add(thing.serial);
            victim.stow(thing);
          } else take.push(thing);
        }
        // What their quest still needs stays in their pack (game/quests/quests.ts).
        const quests = use<{ keepsOnDeath(who: Being, thing: Thing): boolean }>('quests');
        if (!young)
          take.push(
            ...(victim.pack?.contents() ?? []).filter(
              (thing) =>
                !kept.has(thing.serial) &&
                thing.data['blessed'] !== true &&
                !insurance?.keeps(victim, thing, killer) &&
                quests?.keepsOnDeath(victim, thing) !== true &&
                // A quest item is its owner's alone, and goes nowhere else (game/quests/ml-quests.ts).
                !thing.questItem,
            ),
          );
        // What is cursed (Stygian Abyss's scroll binder) goes to the body all the same, even from the young.
        else take.push(...(victim.pack?.contents() ?? []).filter((thing) => cursed(thing)));
      }
      const quarrels = victim.quarrels;
      const corpse = engine.layCorpse(
        victim,
        take,
        {
          criminal: victim.criminal,
          murderer: victim.murderer,
          // Whoever the owner attacked, and whoever attacked them without that being a crime.
          fairGame: [
            ...quarrels.aggressed.keys(),
            ...[...quarrels.aggressors]
              .filter(([, entry]) => !entry.criminal)
              .map(([serial]) => serial),
          ],
        },
        { keepPlaces: engine.era.atLeast('aos') },
      );
      arm(corpse, mine.corpseMinutes * 60);
      return corpse;
    }

    /** A ghost wears a shroud. It is never saved: it is put on whenever a dead character is in the world. */
    function dressGhost(ghost: Being): void {
      if (
        ghost.gone ||
        !ghost.dead ||
        ghost.worn().some(({ layer }) => layer === layers.outerTorso)
      )
        return;
      ghost.dress(DEATH_SHROUD, layers.outerTorso, { passing: true });
    }

    /** Takes the shroud off someone returned to life and gives them a plain grey robe to walk home in. */
    function dressRisen(risen: Being): void {
      for (const { thing } of risen.worn()) if (thing.graphic === DEATH_SHROUD) thing.remove();
      if (risen.worn().some(({ layer }) => layer === layers.outerTorso)) return;
      risen.dress(ROBE, layers.outerTorso, { hue: DEATH_ROBE_HUE });
    }

    /**
     * From Age of Shadows on: the owner double-clicks their own corpse and has
     * it all back. False, and nothing done, before that era, for anyone else,
     * or from too far off; the corpse then opens as any container does.
     */
    function selfLoot(owner: Being, corpse: Thing): boolean {
      const kept = engine.corpseOf(corpse);
      if (
        !engine.era.atLeast('aos') ||
        !kept ||
        kept.owner !== owner.serial ||
        owner.dead ||
        !corpse.spot ||
        owner.distanceTo(corpse.spot) > 2
      )
        return false;
      const pack = owner.pack;
      const wornAt = new Map(kept.worn.map((one) => [one.serial, one.layer]));
      let gathered = false;
      let left = false;
      // The robe they rose in goes into the pack, to make way for what they wore before.
      const robe = owner
        .worn()
        .find((one) => one.layer === layers.outerTorso && one.thing.graphic === ROBE);
      if (robe && corpse.contents().length > 0) owner.stow(robe.thing);
      for (const thing of corpse.contents()) {
        const layer = wornAt.get(thing.serial);
        if (layer !== undefined) {
          if (owner.putOn(thing, layer)) {
            gathered = true;
            continue;
          }
        }
        if (pack && pack.fits(thing.graphic, thing.amount)) {
          owner.stow(thing, thing.inside);
          gathered = true;
        } else left = true;
      }
      if (!gathered) return false;
      if (!left) {
        owner.sound(SOUND_GATHER);
        owner.tellCliloc(GATHERED_ALL);
        // The bones lie their full time from now, with anything still among them.
        if (!kept.bones) toBones(corpse);
      } else owner.tellCliloc(GATHERED_SOME);
      owner.refreshStatus();
      return true;
    }

    // ---- a creature's loot shared out, from Samurai Empire on -------------------------

    const INSTANCED_MS = 3 * 60_000;
    /** The harm each player has done each creature (a pet's counted as its master's), in the order they began, and its hit points when last hurt. */
    const harmDone = new Map<number, { by: Map<number, number>; lastHits: number }>();
    const responsible = (by: Being | undefined): Being | undefined =>
      by?.isPlayer ? by : by?.master?.isPlayer ? by.master : undefined;
    function noteHarm(who: Being, by: Being | undefined, amount: number): void {
      if (who.isPlayer) return;
      const entry = harmDone.get(who.serial) ?? {
        by: new Map<number, number>(),
        lastHits: who.hitsMax,
      };
      harmDone.set(who.serial, entry);
      const player = responsible(by);
      if (player && amount > 0)
        entry.by.set(player.serial, (entry.by.get(player.serial) ?? 0) + amount);
    }
    onHurt((who, by, amount) => {
      noteHarm(who, by, amount);
      const entry = harmDone.get(who.serial);
      if (entry) entry.lastHits = who.hits;
    });

    // What was kept of a creature gone from the world (taken away, not killed) is forgotten.
    every(60, () => {
      for (const serial of harmDone.keys()) if (!shard.being(serial)) harmDone.delete(serial);
    });

    /** Who had earned a share of the creatures that have just died, by serial. */
    const rightsAtDeath = new Map<number, number[]>();
    /** And every player who had done them any harm. */
    const harmersAtDeath = new Map<number, number[]>();
    /** Who has earned a share of a creature's loot by the harm they did it: for one that has just died, who had. Nobody in the Second Age, which counted no shares. */
    function lootingRights(victim: Being): number[] {
      if (!engine.era.atLeast('uor')) return [];
      const atDeath = rightsAtDeath.get(victim.serial);
      if (atDeath) return [...atDeath];
      const entry = harmDone.get(victim.serial);
      if (!entry || entry.by.size === 0) return [];
      const rights = [...entry.by].map(([serial, harm], i) => ({
        serial,
        harm: i === 0 ? Math.trunc(harm * 1.25) : harm,
      }));
      const top = Math.max(...rights.map((one) => one.harm));
      const hits = victim.hitsMax;
      // From Stygian Abyss a share is earned by 6% of the most harm anyone did; from Samurai Empire, by a
      // part of the most that is the smaller the stronger the creature; before it, by three tenths of the most (Publish 5).
      const least = engine.era.atLeast('sa')
        ? Math.trunc(top * 0.06)
        : engine.era.atLeast('se')
          ? Math.trunc(top / (hits >= 3000 ? 16 : hits >= 1000 ? 8 : hits >= 200 ? 4 : 2))
          : top * 0.3;
      return rights.filter((one) => one.harm >= least).map((one) => one.serial);
    }

    /** Every player who did a creature harm (a pet's is its master's), however little. */
    const harmedBy = (victim: Being): number[] => [
      ...(harmDone.get(victim.serial)?.by.keys() ?? harmersAtDeath.get(victim.serial) ?? []),
    ];

    /** Who sees a share: its owner and those in the owner's party now. */
    const shareOf = (owner: number): number[] => {
      const who = shard.being(owner);
      const party =
        who &&
        use<{ membersOf(who: Being): Being[] }>('parties')
          ?.membersOf(who)
          .map((one) => one.serial);
      return [...new Set([owner, ...(party ?? [])])];
    };

    /** A corpse's loot shared out: piles split evenly among the owners where they go round, the rest dealt out in turn. */
    function shareOut(corpse: Thing, owners: number[]): void {
      const until = Date.now() + INSTANCED_MS;
      const order = [...owners];
      // All but the first and last are shuffled.
      for (let i = 1; i < order.length - 1; i++) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j]!, order[i]!];
      }
      const single: Thing[] = [];
      for (const thing of corpse.contents()) {
        if (thing.seenBy) continue;
        if (!thing.stacks || thing.amount < order.length) {
          single.push(thing);
          continue;
        }
        const each = Math.trunc(thing.amount / order.length);
        const left = thing.amount % order.length;
        for (let j = 0; j < (left === 0 ? order.length - 1 : order.length); j++)
          thing.split(each)?.setSeenBy(shareOf(order[j]!), until);
        if (left === 0) thing.setSeenBy(shareOf(order[order.length - 1]!), until);
        else single.push(thing);
      }
      single.forEach((thing, i) => thing.setSeenBy(shareOf(order[i % order.length]!), until));
      corpse.set('instancedUntil', until);
    }

    onDeath((victim, killer, corpse) => {
      // A death that gives no awards (a change of form laid out as one) gives nobody a right to anything.
      if (victim.isPlayer || victim.summoned || victim.noKillAwards) {
        harmDone.delete(victim.serial);
        return;
      }
      // The blow that killed it is harm done too: what it took or, of one struck down outright, what it had left when last hurt.
      const last = use<{ killingBlow(victim: Being): number | undefined }>('combat')?.killingBlow(
        victim,
      );
      noteHarm(victim, killer, last ?? harmDone.get(victim.serial)?.lastHits ?? victim.hitsMax);
      const owners = new Set<number>();
      const master = victim.master;
      if (master?.isPlayer) owners.add(master.serial);
      const rights = lootingRights(victim);
      const shared = engine.era.atLeast('se');
      for (const serial of engine.era.atLeast('uor')
        ? rights
        : (harmDone.get(victim.serial)?.by.keys() ?? []))
        owners.add(serial);
      // Kept a moment, for what else asks who had a right to it once it is dead (a quest's kills).
      harmersAtDeath.set(victim.serial, harmedBy(victim));
      harmDone.delete(victim.serial);
      rightsAtDeath.set(victim.serial, rights);
      after(2, () => {
        rightsAtDeath.delete(victim.serial);
        harmersAtDeath.delete(victim.serial);
      });
      if (owners.size === 0 || !corpse) return;
      if (!shared) {
        corpse.set(EARNED_BY, { by: [...owners], until: Date.now() + EARNED_MS });
        return;
      }
      // What else goes into it as it dies (its magic loot) goes in first.
      after(0, () => {
        if (corpse.contents().length > 0) shareOut(corpse, [...owners]);
      });
    });

    /** A share is not taken, nor used, by one who does not see it. */
    const notTheirs = (by: Being, thing: Thing): boolean => {
      const seen = thing.seenBy;
      return by.isPlayer && !by.isStaff && seen !== undefined && !seen.includes(by.serial);
    };
    forbid('lift', (by, thing) =>
      notTheirs(by, thing) ? 'You did not earn the right to loot this creature!' : undefined,
    );
    forbid('use', (by, thing) =>
      notTheirs(by, thing) ? 'You did not earn the right to loot this creature!' : undefined,
    );

    // ---- a creature's corpse before Samurai Empire: for two minutes, theirs who earned it ----

    /** Where such a corpse keeps who earned it, and until when (milliseconds since 1970). */
    const EARNED_BY = 'earned by';
    const EARNED_MS = 2 * 60_000;
    /** The creature's corpse a thing is, or lies in however deep. */
    function carcassOf(thing: Thing | undefined): Thing | undefined {
      let at = thing;
      for (let depth = 0; at && depth < 16; depth++) {
        if (at.graphic === client.corpse) return at;
        at = at.container;
      }
      return undefined;
    }
    /** Whether a creature's corpse is still kept for those who earned it, and whether someone is one of them (or of their party or guild). */
    function claimOn(corpse: Thing | undefined, who: Being): 'theirs' | "another's" | undefined {
      const kept = corpse?.data[EARNED_BY] as { by: number[]; until: number } | undefined;
      if (!kept || kept.until <= Date.now()) return undefined;
      const guilds = use<{ relation(viewer: Being, target: Being): string | undefined }>('guilds');
      const earned = kept.by.some((serial) => {
        if (serial === who.serial || shareOf(serial).includes(who.serial)) return true;
        const one = shard.being(serial);
        return one !== undefined && guilds?.relation(who, one) === 'ally';
      });
      return earned ? 'theirs' : "another's";
    }
    const notEarned = (by: Being, thing: Thing | undefined): boolean =>
      by.isPlayer && !by.isStaff && claimOn(carcassOf(thing), by) === "another's";
    const underTrammel = (who: Being): boolean =>
      engine.maps().find((one) => one.id === who.map)?.trammelRules === true;
    /** You did not earn the right to loot this creature! */
    const NOT_EARNED = { cliloc: 1005035 };
    forbid('lift', (by, thing) =>
      thing.graphic !== client.corpse && notEarned(by, thing) && underTrammel(by)
        ? NOT_EARNED
        : undefined,
    );
    forbid('use', (by, thing) =>
      notEarned(by, thing) && underTrammel(by) ? NOT_EARNED : undefined,
    );
    onHandle((by, thing, how, from) => {
      if (how === 'use') {
        // Looting this monster corpse will be a criminal act!
        if (thing.graphic === client.corpse && notEarned(by, thing)) by.tellCliloc(1005036);
      } else if (from && notEarned(by, from))
        use<{ criminalAction(who: Being, announce: boolean): void }>('law')?.criminalAction(
          by,
          true,
        );
    });
    /** How a creature's corpse's name appears to someone: blue while it is another's; orange, from Lord Blackthorn's Revenge (Publish 14), while they have earned it. */
    function carcassSeen(corpse: Thing, viewer: Being): number | undefined {
      const claim = claimOn(corpse, viewer);
      if (claim === "another's") return client.noto.innocent;
      return claim === 'theirs' && engine.era.atLeast('lbr') ? ORANGE : undefined;
    }

    /** What is carved from a creature's corpse while it is instanced is the carver's. */
    function carved(corpse: Thing, thing: Thing, carver: Being): void {
      const until = Number(corpse.data['instancedUntil'] ?? 0);
      if (Date.now() < until && thing.isWithin(corpse))
        thing.setSeenBy(shareOf(carver.serial), until);
    }

    // ---- creatures rummaging through corpses, in every era ------------------------------

    /**
     * Rummaging, for a creature whose kind rummages
     * (`rummages`), nobody's and not summoned, asked as it thinks (game/creatures/creatures.ts):
     * once its time has come, half the time it looks for a corpse with
     * something in it within two paces, and takes one thing of it at random
     * that its pack will hold, "*rummages through a corpse and takes an item*"
     * (1008086). Then it waits one to four minutes; with nothing taken, a
     * quarter to three quarters of one. Under Trammel's rules it takes nothing
     * from a player's corpse that would be a crime to loot (an innocent's,
     * whom it did no wrong). It is given a pack if it has none (a creature
     * carries its loot in one), and what it took falls into its own corpse when it dies. A creature's corpse shared
     * out among those who earned it (from Samurai Empire on) is rummaged
     * whole: what is rummaged is not shared out.
     */
    function rummageNow(self: Being): void {
      const now = engine.now();
      if (now < Number(self.data['rummageAt'] ?? 0)) return;
      const took = Math.random() < 0.5 && rummage(self);
      const [least, most] = took ? [60, 240] : [15, 45];
      self.data['rummageAt'] = now + least + Math.random() * (most - least);
    }
    function rummage(self: Being): boolean {
      const trammel = engine.maps().find((one) => one.id === self.map)?.trammelRules === true;
      const corpse = engine
        .thingsNear(self, 2)
        .find(
          (thing) =>
            thing.graphic === client.corpse &&
            thing.contents().length > 0 &&
            !(trammel && engine.lootingIsCrime(self, thing)),
        );
      if (!corpse) return false;
      const pack = self.pack ?? self.dress(0x0e75, layers.backpack);
      const things = corpse.contents();
      for (let i = 0; i < things.length; i++) {
        const thing = things[Math.floor(Math.random() * things.length)]!;
        if (!thing.exists || !pack.fits(thing.graphic, thing.amount)) continue;
        if (!thing.putIn(pack)) continue;
        thing.set('rummaged', true);
        self.emote('rummages through a corpse and takes an item'); // 1008086
        return true;
      }
      return false;
    }
    // What a creature took from the dead goes into its own corpse, which lies where it fell.
    onDeath((victim) => {
      if (victim.isPlayer) return;
      const taken = (victim.pack?.contents() ?? []).filter((one) => one.data['rummaged'] === true);
      if (taken.length === 0) return;
      const corpse = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === client.corpse && engine.corpseOf(thing) === undefined)
        .at(-1);
      if (!corpse) return;
      for (const thing of taken) {
        thing.set('rummaged', undefined);
        thing.putIn(corpse);
      }
    });

    // Corpses already in the world pick their clocks up where they were: those read from the save, and those whose
    // clocks were taken down when the scripts were last read. How long each has left is worked out from the time of
    // day it died.
    for (const corpse of engine.corpses()) {
      const kept = engine.corpseOf(corpse);
      if (kept)
        arm(
          corpse,
          kept.bones
            ? bonesLeft(corpse, kept.died)
            : (kept.died - Date.now()) / 1000 + mine.corpseMinutes * 60,
        );
    }

    provide('corpses', {
      layOut,
      dressGhost,
      dressRisen,
      selfLoot,
      carved,
      rummage: rummageNow,
      lootingRights,
      harmedBy,
      carcassSeen,
    });
  },
  "What becomes of a player who dies: the corpse with their belongings, the bones it turns to, and the ghost's shroud.",
);
