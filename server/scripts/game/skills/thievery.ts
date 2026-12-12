import { system, type Being, type Thing } from '@uojs/server/scripting';
import type { MonsterStealing } from './monster-stealing.ts';

/**
 * Snooping and Stealing, in every era.
 *
 * Snooping: another player's pack, double-clicked from beside them, is
 * peeked into on a roll of Snooping; one they notice (as often as Snooping
 * falls short of a roll to a hundred) tells them who is peeking. Each peek
 * costs a little karma. Nobody snoops into what staff carry, nor where they
 * may not harm whom they would snoop on.
 *
 * Stealing: aimed at a thing beside them (in another's pack they have
 * snooped into, or in a container lying about), or at someone (a thing from
 * their pack at random), with both hands free. Only members of the thieves'
 * guild steal from players; nothing is stolen from shopkeepers, staff or
 * corpses, nor what is worn, blessed or fixed in place, nor anything over ten
 * stones, nor from Age of Shadows on a container. The chance is by weight:
 * ten points of skill to a stone, give or take; of a pile, as much as the
 * skill carries. A thief may be caught (as often as Stealing falls short of
 * a roll to 150): those about see it, and stealing from the innocent is a
 * crime. A thing stolen from a player (no container, nothing of a pile)
 * is theirs again if the thief dies with it within two minutes: it goes
 * back into their pack, or to their feet. A faction's sigil is stolen as game/features/factions/index.ts has it. An artifact a
 * dungeon lays out to be stolen (from High Seas, Wrong's: game/features/wrong/index.ts) is
 * stolen from 100 Stealing, from beside it, and nobody is caught at it.
 * From Mondain's Legacy (Publish 57) a monster is stolen from once in its
 * lifetime: what it carries, and a grandmaster's chance of a rare thing
 * (monster-stealing.ts).
 *
 * Offered as "thievery".
 */
const random = (n: number): number => Math.floor(Math.random() * n);

/** How long a thing stolen from a player goes back to them if the thief dies with it. */
const STOLEN_SECONDS = 120;

export interface Thievery {
  snoop(by: Being, container: Thing): void;
  steal(by: Being): void;
  /** Whether a thing was stolen from a player in the last two minutes (such a thing is not traded). */
  isStolen(thing: Thing): boolean;
}

export default system(
  'thievery',
  ({ engine, shard, provide, use, onDeath }) => {
    const handsFree = (who: Being): boolean =>
      !who.worn().some(({ layer }) => layer === 1 || layer === 2);
    const mayHarm = (by: Being, target: Being): boolean =>
      engine.forbidden('harm', by, target) === undefined;

    function snoop(by: Being, container: Thing): void {
      const owner = container.holder;
      if (!owner || owner.is(by)) return;
      if (!by.isStaff && (owner.map !== by.map || by.distanceTo(owner) > 1))
        return by.tellCliloc(500446); // That is too far away.
      if (owner.dead || !owner.isPlayer) return;
      if (owner.isStaff && !by.isStaff) return by.tellCliloc(500209); // You can not peek into the container.
      if (!by.isStaff && !mayHarm(by, owner)) return by.tellCliloc(1001018); // You cannot perform negative acts on your target.
      if (!by.isStaff && by.skill('Snooping') < random(100))
        owner.tell(`You notice ${by.name} peeking into your belongings!`);
      if (!by.isStaff)
        use<{ awardKarma(who: Being, offset: number): void }>('fame')?.awardKarma(by, -4);
      if (by.isStaff || by.checkSkill('Snooping', by.skill('Snooping') / 100, container))
        return by.lookIn(container);
      by.tellCliloc(500210); // You failed to peek into the container.
      if (by.skill('Hiding') / 2 < random(100)) by.reveal();
    }

    function steal(by: Being): void {
      if (!handsFree(by)) return by.tellCliloc(1005584); // Both hands must be free to steal.
      by.reveal();
      by.tellCliloc(502698); // Which item do you want to steal?
      by.pickThen(
        (picked) => {
          by.reveal();
          const target = picked?.being;
          let thing = picked?.thing;
          // From Mondain's Legacy a monster is stolen from once in its lifetime, what it carries and perhaps a rare thing (monster-stealing.ts).
          const monsters = use<MonsterStealing>('monster-stealing');
          const monster = target && monsters?.isMonster(target) ? target : undefined;
          if (monster && monsters) {
            if (by.distanceTo(monster) > 1) return by.tellCliloc(502703); // You must be standing next to an item to steal it.
            if (monsters.stolen(monster)) return by.tellCliloc(1094948); // That creature has already been stolen from.  There is nothing left to steal.
            monsters.stock(monster);
          }
          if (target?.shop) return by.tellCliloc(1005598); // You can't steal from shopkeepers.
          if (target) {
            const loose = target.pack?.contents() ?? [];
            thing = loose[random(loose.length)];
          }
          if (monster && monsters) {
            if (thing) attempt(by, thing);
            monsters.rare(by, monster);
            monsters.markStolen(monster);
            return;
          }
          if (!thing) return by.tellCliloc(502710); // You can't steal that!
          // A faction's sigil is the factions' to say.
          if (thing.kind === 'faction sigil')
            return void use<{ stealSigil(by: Being, sigil: Thing): void }>('factions')?.stealSigil(
              by,
              thing,
            );
          // Vice vs Virtue's sigil, from High Seas, is its system's to say (game/features/vice-vs-virtue/index.ts).
          if (thing.kind === 'vvv sigil')
            return void use<{ stealSigil(by: Being, sigil: Thing): void }>('vvv')?.stealSigil(
              by,
              thing,
            );
          attempt(by, thing);
        },
        undefined,
        { ground: false },
      );
    }

    /**
     * An artifact a system lays out to be stolen (`stealable`: the system's
     * name), as the rare things of a dungeon are (Wrong's, from High Seas):
     * only from 100 Stealing (1060025), from beside it, by its weight as
     * anything is; the thief is never caught at it, and the system that
     * laid it gives it (`stolen`).
     */
    function stealArtifact(by: Being, thing: Thing, keeper: string): void {
      const at = thing.spot;
      if (!at || thing.map !== by.map || by.distanceTo(at) > 1) return by.tellCliloc(502703); // You must be standing next to an item to steal it.
      const skill = by.skill('Stealing');
      // What a system marks `stealAtAnySkill` (the Treasures of Doom's ancient clay vases) is stolen as any thing is, by its weight.
      if (skill < 100 && thing.data['stealAtAnySkill'] !== true)
        return by.tellCliloc(1060025, undefined, { hue: 0x66d }); // You're not skilled enough to attempt the theft of this item.
      const pile = Math.ceil(Math.min(10, thing.weight)) * 10;
      // Too heavy for their skill is too hard to learn from: the chance is handed over as it is.
      if (!by.checkSkill('Stealing', (skill - (pile - 22.5)) / 50, thing))
        return by.tellCliloc(502723); // You fail to steal the item.
      const given = use<{ stolen(thing: Thing, by: Being): boolean }>(keeper)?.stolen(thing, by);
      if (!given) return by.tellCliloc(1048147); // Your backpack can't hold anything else.
      by.tellCliloc(502724); // You succesfully steal the item.
    }

    const inThievesGuild = (who: Being): boolean =>
      who.isPlayer &&
      use<{ guildOf(who: Being): string | undefined }>('npc-guilds')?.guildOf(who) ===
        'thief guildmaster';

    function attempt(by: Being, thing: Thing): void {
      const keeper = thing.data['stealable'];
      if (typeof keeper === 'string' && !thing.container) return stealArtifact(by, thing, keeper);
      const owner = thing.holder;
      if (owner?.isPlayer && !owner.is(by) && !inThievesGuild(by)) return by.tellCliloc(1005596); // You must be in the thieves guild to steal from other players.
      if (owner?.shop) return by.tellCliloc(1005598); // You can't steal from shopkeepers.
      const at = owner ?? thing.container?.spot;
      if (!at || by.distanceTo(at) > 1 || (owner && owner.map !== by.map))
        return by.tellCliloc(502703); // You must be standing next to an item to steal it.
      if (owner?.is(by)) return by.tellCliloc(502704); // You catch yourself red-handed.
      if (owner && owner.worn().some((worn) => worn.thing.serial === thing.serial))
        return by.tellCliloc(1005585); // You cannot steal items which are equiped.
      if (
        !thing.container ||
        !thing.movable ||
        thing.data['blessed'] === true ||
        (owner?.isStaff ?? false)
      )
        return by.tellCliloc(502710);
      if (engine.era.atLeast('aos') && thing.isContainer) return by.tellCliloc(502710);
      if (engine.corpseOf(thing.container)) return by.tellCliloc(502710);
      if (owner && !mayHarm(by, owner)) return;
      const weight = thing.weight;
      // What is weighed is one of a pile (with what it holds), not the whole pile: a thief may take part of it.
      const one = thing.stacks && thing.amount > 1 ? weight / thing.amount : weight;
      if (one > 10) return by.tell('That is too heavy to steal.');
      const skill = by.skill('Stealing');
      let amount = thing.amount;
      if (thing.stacks && thing.amount > 1) {
        const each = Math.max(0.1, weight / thing.amount);
        amount = 1 + random(Math.max(1, Math.min(thing.amount, Math.trunc(skill / 10 / each))));
      }
      const pile = Math.ceil((weight / thing.amount) * amount) * 10;
      if (!by.checkSkill('Stealing', (skill - (pile - 22.5)) / 50, thing)) {
        by.tellCliloc(502723); // You fail to steal the item.
        return caught(by, owner, skill);
      }
      const pack = by.pack;
      if (!pack || !pack.fits(thing.graphic, amount)) return by.tellCliloc(1048147); // Your backpack can't hold anything else.
      if (amount < thing.amount) {
        pack.add(thing.graphic, amount);
        thing.consume(amount);
      } else {
        thing.putIn(pack);
        // What is neither a container nor of a pile is its owner's again if the thief dies with it soon.
        if (owner?.isPlayer && !thing.isContainer && !thing.stacks) remember(thing, by, owner);
      }
      by.tellCliloc(502724); // You succesfully steal the item.
      caught(by, owner, skill);
    }

    /**
     * As often as Stealing falls short of a roll to 150, the thief is seen:
     * a crime against an innocent who is not of the thieves' guild. Seen or
     * not, a player who steals (or tries to) from such an innocent player
     * may be attacked by them freely from then on.
     */
    function caught(by: Being, owner: Being | undefined, skill: number): void {
      const law = use<{
        notoriety(viewer: Being, target: Being): number;
        criminalAction(who: Being, announce: boolean): void;
        /** Lets one player attack another freely from now on (game/law). */
        permaFlag?(aggressor: Being, victim: Being): void;
      }>('law');
      const innocentOutsider = (victim: Being): boolean =>
        !inThievesGuild(victim) && law?.notoriety(by, victim) === 1;
      if (owner?.isPlayer && by.isPlayer && innocentOutsider(owner)) law?.permaFlag?.(by, owner);
      if (skill >= random(150)) return;
      if (!owner || innocentOutsider(owner)) law?.criminalAction(by, false);
      if (!owner) return;
      for (const who of by.nearby(8))
        if (who.isPlayer && !who.is(by))
          who.tell(`You notice ${by.name} trying to steal from ${owner.name}.`);
      engine.harmed(by, owner);
    }

    // ---- what was stolen goes back if the thief dies with it ------------------------

    /** What was lately stolen from players, by the thing's serial: the thief, the victim, and until when (the game's clock). */
    const stolen = new Map<
      number,
      { thing: Thing; thief: number; victim: number; until: number }
    >();
    const forgetOld = (): void => {
      for (const [serial, entry] of stolen)
        if (entry.until <= engine.now() || !entry.thing.exists) stolen.delete(serial);
    };
    function remember(thing: Thing, thief: Being, victim: Being): void {
      forgetOld();
      stolen.set(thing.serial, {
        thing,
        thief: thief.serial,
        victim: victim.serial,
        until: engine.now() + STOLEN_SECONDS,
      });
    }
    const isStolen = (thing: Thing): boolean => {
      forgetOld();
      return stolen.has(thing.serial);
    };
    /** Whether a thing is on someone, or in the body they have just left. */
    function diedWith(thing: Thing, who: Being): boolean {
      if (thing.holder?.is(who)) return true;
      let top = thing;
      for (let depth = 0; top.container && depth < 32; depth++) top = top.container;
      return engine.corpseOf(top)?.owner === who.serial;
    }
    onDeath((thief) => {
      if (!thief.isPlayer) return;
      forgetOld();
      for (const [serial, entry] of [...stolen]) {
        if (entry.thief !== thief.serial) continue;
        stolen.delete(serial);
        const victim = shard.being(entry.victim);
        if (!victim || victim.gone || !diedWith(entry.thing, thief)) continue;
        const pack = victim.pack;
        if (pack?.canHold(entry.thing) && entry.thing.putIn(pack))
          victim.tellCliloc(1010464); // the item that was stolen is returned to you.
        else if (entry.thing.place({ map: victim.map, x: victim.x, y: victim.y, z: victim.z }))
          victim.tellCliloc(1010463); // the item that was stolen from you falls to the ground.
      }
    });

    provide('thievery', { snoop, steal, isStolen } satisfies Thievery);
  },
  'Snooping into packs and Stealing from them.',
);
