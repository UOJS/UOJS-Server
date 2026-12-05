import { client, system, type Being, type Creature, type Thing } from '@uojs/server/scripting';
import { SOLID_LOOKS } from '../features/veteran-rewards/reward-items.ts';
import { MOUNT_ITEMS } from './_mounts.ts';
import type { Pets } from './pets.ts';
import type { BuffIcons } from '../combat/_buff-icons.ts';
import type { EndlessAccounts } from '../social/endless-accounts.ts';

/**
 * Riding, in every era.
 *
 * A master double-clicks their own pet that can be ridden (`ridable` in its
 * script: a horse, an ostard, a nightmare), standing beside it, and is up on
 * it: the creature leaves the world, kept by the pets system as theirs and
 * still taking its place among their hands, and an item on their mount
 * layer stands for it, which the client draws them on. Double-clicking
 * themselves brings it back down beside them, as it was. Staff may ride
 * anything that can be ridden, tamed or not.
 *
 * Not in another shape (Polymorph, a necromancer's form), not twice, not a
 * poisoned mount, not one that is not theirs or is
 * further than a step away, each with the client's own words for it. A cu
 * sidhe (Mondain's Legacy) carries only an elf, or a master of another race
 * in the Pads of the Cu Sidhe. A unicorn carries only a woman and a ki-rin
 * only a man; and each helps its rider in danger, an hour apart: a unicorn
 * may cure a rider who is poisoned and struck below forty hit points, a
 * ki-rin calls lightning (35 to 100 harm) on whoever strikes its rider
 * below thirty. A
 * rider who dies, or is knocked off by a Dismount, is put on foot with the
 * mount beside them; one knocked off is too dazed to ride for ten seconds,
 * and the one who did it may not get on a mount for as long. From Mondain's
 * Legacy on one in a ninja's animal form is knocked out of it as off a
 * mount (a Dismount, a Riding Swipe, a bola), and dazed the same.
 *
 * A gargoyle player (Stygian Abyss) rides nothing, ethereal or living; a
 * gargoyle in the air counts as mounted to whatever asks (the moves that
 * need a rider, or one on foot), and is knocked out of it as a rider is
 * knocked off (game/people/flying.ts): dazed, or by a Riding Swipe kept out of the air
 * until whole again.
 *
 * Riding is quicker (the server's step pacing, movement.ts), and costs a
 * point of stamina every forty-eight steps where walking costs one in
 * sixteen (weight.ts); a rider cannot creep, so any step gives a hider away.
 *
 * Not ridden: what was summoned, which is gone when its time is up.
 *
 * From Endless Journey an Endless Journey account "may not mount pack animals
 * with items in their pack" (Publish 99; game/social/endless-accounts.ts, 1158189); a
 * pack animal ridden with things in its pack is marked so on its mount item
 * (`packed`), and its rider is warned of it coming into the game.
 *
 * Offered to the rest of the game as "mounts".
 */

const { layers } = client;

/** The client's words. */
const Says = {
  ownForm: 1062061, // You cannot ride a mount in your current form.
  polymorphed: 1061628, // You can't do that while polymorphed.
  dazed: 1040024, // You are still too dazed from being knocked off your mount to ride!
  recovering: 1070859, // You cannot mount while recovering from a dismount special maneuver.
  dismountFirst: 1005583, // Please dismount first.
  tooIll: 1049692, // This mount is too ill to ride.
  untamed: 501263, // That mount does not look broken! You would have to tame it to ride it.
  notYours: 501264, // This isn't your mount; it refuses to let you ride.
  tooFar: 500206, // That is too far away to ride.
  heal: 1062934, // You must heal your mount before riding it.
  elvesOnly: 1072203, // Only Elves may use this.
  pads: 1071981, // Your boots allow you to mount the Cu Sidhe.
  gargoyles: 1112281, // the client's words that a gargoyle may not ride
} as const;

/** What the flying system offers riding: a gargoyle in the air is knocked down as a rider is knocked off. */
interface Flight {
  isFlying(who: Being): boolean;
  ground(who: Being): boolean;
}

/** Bodies that are people's own: a rider must be in one. */
const PEOPLE = new Set([
  400, 401, 402, 403, 605, 606, 607, 608, 666, 667, 694, 695, 744, 745, 750, 751, 970, 987, 988,
  990, 991, 994,
]);

export interface Mounts {
  /** What someone is riding: the item that stands for it, if they are riding anything. */
  mountOf(who: Being): Thing | undefined;
  isMounted(who: Being): boolean;
  /** Gets someone up on a creature, if they may: why not, if they may not. */
  ride(rider: Being, creature: Creature): string | undefined;
  /**
   * Puts a rider on foot, with what they rode beside them. `dazedSeconds`
   * for one knocked off, who may not ride again for so long; `untilHealed`
   * for one swiped off by a Riding Swipe, who may not get back on that same
   * creature until it is at full health (any other mount will do).
   */
  dismount(
    rider: Being,
    options?: { dazedSeconds?: number; untilHealed?: boolean },
  ): Creature | undefined;
  /**
   * Whether someone can be knocked down as from a mount: riding, or from
   * Mondain's Legacy on in an animal form. `dismount` knocks one in an
   * animal form out of it (and dazes them as asked).
   */
  unseatable(who: Being): boolean;
  /** Whether someone is in a ninja's animal form and, from Mondain's Legacy on, would be knocked out of it rather than off a mount. */
  inAnimalForm(who: Being): boolean;
  /** Keeps someone off any mount for so many seconds, for knocking another off one. */
  recover(who: Being, seconds: number): void;
  /** Summons an ethereal mount from its statuette and rides it: drawn as the graphic given, in the hue given. */
  summonEthereal(rider: Being, statuette: Thing, mountedGraphic: number, hue: number): void;
  /**
   * What keeps someone off a mount now, and so a gargoyle out of the air:
   * dazed by a fall, getting their breath back after knocking another down,
   * or (`swiped`) knocked out of the air by a Riding Swipe and not yet whole
   * again. Nothing if nothing does.
   */
  keptOff(who: Being): 'dazed' | 'recovering' | 'swiped' | undefined;
}

export default system(
  'mounts',
  ({ engine, shard, use, provide, onUseBeing, onDeath, onHurt, onLogout }) => {
    const pets = (): Pets | undefined => use<Pets>('pets');
    /** Who may not ride until when, and why: dazed by a fall, or getting their breath back after knocking another down. */
    const blocked = new Map<number, { until: number; why: 'dazed' | 'recovering' }>();
    /** Who may not ride one creature (by serial) again until it is at full health: swiped off it by a Riding Swipe. */
    const hurtMounts = new Map<number, number>();
    /** Keeps someone off a mount for a while, with its icon counting down from Mondain's Legacy on. */
    const keepOff = (who: Being, seconds: number, why: 'dazed' | 'recovering'): void => {
      blocked.set(who.serial, { until: engine.now() + seconds, why });
      use<BuffIcons>('buff-icons')?.show(who, 'dismount prevention', { seconds });
    };

    const mountOf = (who: Being): Thing | undefined =>
      who.worn().find(({ layer }) => layer === layers.mount)?.thing;
    const flight = (): Flight | undefined => use<Flight>('flying');
    /** A gargoyle in the air (Stygian Abyss's), who is knocked down as a rider is knocked off. */
    const flying = (who: Being): boolean => flight()?.isFlying(who) === true;
    /** Gargoyles knocked out of the air by a Riding Swipe: kept out of it until they are whole again. */
    const swipedFliers = new Set<number>();
    function keptOff(who: Being): 'dazed' | 'recovering' | 'swiped' | undefined {
      if (swipedFliers.has(who.serial)) {
        if (who.hits < who.hitsMax && !who.dead) return 'swiped';
        swipedFliers.delete(who.serial);
      }
      const block = blocked.get(who.serial);
      return block && block.until > engine.now() ? block.why : undefined;
    }
    const inAnimalForm = (who: Being): boolean =>
      use<{ formOf?(who: Being): string | undefined }>('moves')?.formOf?.(who) !== undefined;
    /** From Mondain's Legacy on, one in an animal form falls out of it as a rider falls off. */
    const formFalls = (who: Being): boolean =>
      engine.era.atLeast('ml') && !mountOf(who) && inAnimalForm(who);

    /** Whether a creature is a pack animal with things in its pack. */
    const packed = (creature: Being): boolean =>
      creature.natural?.packAnimal === true && (creature.pack?.contents().length ?? 0) > 0;

    function refusal(rider: Being, creature: Creature): number | undefined {
      if (!PEOPLE.has(rider.body))
        return engine.era.atLeast('aos') ? Says.ownForm : Says.polymorphed;
      // A gargoyle player does not ride: it has its own wings.
      if (rider.race === 'gargoyle' && rider.isPlayer && rider.staffRank === 0)
        return Says.gargoyles;
      const block = blocked.get(rider.serial);
      if (block && block.until > engine.now())
        return block.why === 'dazed' ? Says.dazed : Says.recovering;
      // Swiped off it: not that one again until it is healed.
      if (hurtMounts.get(rider.serial) === creature.serial) {
        if (creature.hits < creature.hitsMax) return Says.heal;
        hurtMounts.delete(rider.serial);
      }
      if (mountOf(rider)) return Says.dismountFirst;
      if (rider.distanceTo(creature) > 1) return Says.tooFar;
      const staff = rider.staffRank > 0;
      if (!staff && creature.masterSerial === undefined) return Says.untamed;
      if (!staff && (creature.masterSerial !== rider.serial || creature.summoned))
        return Says.notYours;
      if (creature.poisoned) return Says.tooIll;
      // An Endless Journey account rides no pack animal with things in its pack (Publish 99).
      if (packed(creature) && use<EndlessAccounts>('endless-accounts')?.isEndless(rider) === true)
        return 1158189; // Endless Journey accounts cannot use this feature.
      // A cu sidhe carries only an elf, or its master in the Pads of the Cu Sidhe.
      if (creature.kind === 'cusidhe' && rider.isPlayer && rider.race !== 'elf' && !staff) {
        const shoes = rider.worn().find(({ layer }) => layer === layers.shoes)?.thing;
        if (shoes?.kind !== 'pads of the cu sidhe') return Says.elvesOnly;
        rider.tellCliloc(Says.pads);
      }
      // A unicorn carries only a woman, a ki-rin only a man.
      if (creature.kind === 'unicorn' && !rider.female && rider.isPlayer && !staff) return 1042318; // The unicorn refuses to allow you to ride it.
      if (creature.kind === 'kirin' && rider.female && rider.isPlayer && !staff) return 1042319; // The Ki-Rin refuses your attempts to mount it.
      // A faction's war horse is ridden only by its own, of rank two or more (game/features/factions/index.ts).
      return use<{ mayRide(rider: Being, creature: Creature): number | undefined }>(
        'factions',
      )?.mayRide(rider, creature);
    }

    function ride(rider: Being, creature: Creature): string | undefined {
      if (rider.dead || creature.dead || !creature.natural?.ridable)
        return 'That cannot be ridden.';
      const no = refusal(rider, creature);
      if (no !== undefined) {
        rider.tellCliloc(no);
        return `refused (${no})`;
      }
      const graphic = MOUNT_ITEMS.get(creature.body);
      const keeper = pets();
      if (graphic === undefined || !keeper) return 'That cannot be ridden.';
      const hue = creature.hue;
      const loaded = packed(creature);
      const item = shard.create(graphic, { map: rider.map, x: rider.x, y: rider.y, z: rider.z });
      if (!item) return 'That cannot be ridden.';
      // A pack animal ridden with things in its pack: an Endless Journey account is warned of it (game/social/endless-accounts.ts).
      if (loaded) item.set('packed', true);
      // What it is and how well it casts are kept on the item, for what it does for its rider (a unicorn's cure).
      item.set('mountKind', creature.kind);
      item.set('mountMagery', creature.skill('Magery'));
      const id = keeper.stable(creature, rider, item);
      item.set('mount', id);
      if (hue) item.setHue(hue);
      if (!rider.putOn(item, layers.mount)) {
        item.remove();
        keeper.unstable(id, { map: rider.map, x: rider.x, y: rider.y, z: rider.z });
        return 'That cannot be ridden.';
      }
      return undefined;
    }

    function dismount(
      rider: Being,
      options: { dazedSeconds?: number; untilHealed?: boolean } = {},
    ): Creature | undefined {
      const item = mountOf(rider);
      // A gargoyle in the air comes down (unless over a flight path, where it cannot), and is kept out of it as a rider is kept off.
      if (!item && flying(rider)) {
        if (!flight()?.ground(rider)) return undefined;
        if (options.dazedSeconds) keepOff(rider, options.dazedSeconds, 'dazed');
        if (options.untilHealed) swipedFliers.add(rider.serial);
        return undefined;
      }
      if (!item) {
        if (!formFalls(rider)) return undefined;
        if (options.dazedSeconds) keepOff(rider, options.dazedSeconds, 'dazed');
        // Their own body and colour back: the form ends with them (game/combat/moves.ts).
        rider.setBody();
        rider.setHue();
        return undefined;
      }
      const id = item.data['mount'];
      if (options.dazedSeconds) keepOff(rider, options.dazedSeconds, 'dazed');
      // An ethereal mount is its statuette again, in the pack.
      const statuette = item.contents().find((thing) => thing.kind?.startsWith('ethereal '));
      if (statuette && rider.pack) statuette.putIn(rider.pack);
      // Brought back first: a pack it carries is held by the item until then.
      const back =
        typeof id === 'number'
          ? pets()?.unstable(id, { map: rider.map, x: rider.x, y: rider.y, z: rider.z })
          : undefined;
      item.remove();
      // An ethereal mount gives back the hand it took.
      if (statuette && rider.isPlayer) rider.refreshStatus();
      if (options.untilHealed && back) hurtMounts.set(rider.serial, back.serial);
      return back;
    }

    // ---- ethereal mounts -------------------------------------------------------

    /** Who is summoning an ethereal mount, and where they stood and how hurt they were when they began. */
    const summoning = new Map<number, { x: number; y: number; hits: number }>();

    /**
     * An ethereal mount: used
     * from the pack, it is summoned for two seconds (three from Age of Shadows
     * on), which a step or a blow undoes, and then ridden, taking one of its
     * rider's hands; got down from, it is its statuette in the pack again.
     */
    function summonEthereal(
      rider: Being,
      statuette: Thing,
      mountedGraphic: number,
      hue: number,
    ): void {
      if (rider.dead) return;
      if (!statuette.holder?.is(rider) || rider.held?.serial === statuette.serial)
        return rider.tellCliloc(1010095); // This must be on your person to use.
      const block = blocked.get(rider.serial);
      if (block && block.until > engine.now())
        return rider.tellCliloc(block.why === 'dazed' ? Says.dazed : Says.recovering);
      if (mountOf(rider)) return rider.tellCliloc(Says.dismountFirst);
      if (!PEOPLE.has(rider.body)) return rider.tellCliloc(Says.polymorphed);
      if (rider.race === 'gargoyle' && rider.isPlayer && rider.staffRank === 0)
        return rider.tellCliloc(Says.gargoyles);
      const keeper = pets();
      if (keeper && keeper.handsFull(rider) + 1 > keeper.hands) return rider.tellCliloc(1049679); // You have too many followers to summon your mount.
      if (summoning.has(rider.serial)) return;
      summoning.set(rider.serial, { x: rider.x, y: rider.y, hits: rider.hits });
      engine.later(engine.era.atLeast('aos') ? 3 : 2, () => {
        const began = summoning.get(rider.serial);
        summoning.delete(rider.serial);
        if (
          !began ||
          rider.gone ||
          rider.dead ||
          !statuette.exists ||
          !statuette.holder?.is(rider) ||
          // Lifted onto the cursor meanwhile, it is in their hand and not on their person.
          rider.held?.serial === statuette.serial ||
          mountOf(rider)
        )
          return;
        if (rider.x !== began.x || rider.y !== began.y || rider.hits < began.hits)
          return rider.tell('You fail to summon your mount.');
        // Made solid by an ethereal retouching tool: its solid look (game/features/veteran-rewards/reward-items.ts).
        const solid = statuette.data['solid'] === true;
        const [graphic, shown] = solid
          ? (SOLID_LOOKS[mountedGraphic] ?? [mountedGraphic, 0])
          : [mountedGraphic, hue];
        const item = shard.create(graphic, {
          map: rider.map,
          x: rider.x,
          y: rider.y,
          z: rider.z,
        });
        if (!item) return;
        if (shown) item.setHue(shown);
        item.set('ethereal', true);
        statuette.putIn(item);
        if (!rider.putOn(item, layers.mount)) {
          if (rider.pack) statuette.putIn(rider.pack);
          item.remove();
        } else if (rider.isPlayer) rider.refreshStatus();
      });
    }

    function recover(who: Being, seconds: number): void {
      keepOff(who, seconds, 'recovering');
    }

    // Double-clicking a creature that can be ridden is getting on it; double-clicking oneself on a mount is getting down.
    onUseBeing((by, target) => {
      if (by.dead) return false;
      if (target.is(by)) {
        if (!mountOf(by)) return false;
        dismount(by);
        return true;
      }
      if (target.isPlayer || !target.natural?.ridable || !MOUNT_ITEMS.has(target.body))
        return false;
      const creature = shard.being(target.serial) as Creature | undefined;
      if (!creature) return false;
      ride(by, creature);
      return true;
    });

    /** How long a unicorn or a ki-rin waits before it helps its rider again, in seconds. */
    const MOUNT_HELP_WAIT = 60 * 60;
    // A unicorn or a ki-rin helps the one it carries as a blow from another leaves them in danger.
    onHurt((who, by) => {
      if (!who.isPlayer || who.dead || who.hits <= 0 || !by || by.is(who)) return;
      const item = mountOf(who);
      const kind = item?.data['mountKind'];
      if (!item || (kind !== 'unicorn' && kind !== 'kirin')) return;
      if (Number(item.data['helpsAgain'] ?? 0) > engine.wallClock()) return;
      if (kind === 'unicorn') {
        const level = who.poisonLevel;
        if (level === undefined || who.hits >= 40) return;
        // The stronger the poison the less likely, and the better the unicorn's Magery the likelier.
        const perLevel = engine.era.atLeast('aos') ? (level < 4 ? 3300 : 3100) : 1750;
        const chance = Math.trunc(
          (10000 +
            Math.trunc(Number(item.data['mountMagery'] ?? 0) * 75) -
            (level + 1) * perLevel) /
            100,
        );
        if (chance <= Math.floor(Math.random() * 100) || !who.cure()) return;
        who.tell('Your mount senses you are in danger and aids you with magic.');
        who.effect(0x373a, { speed: 10, duration: 15 });
        who.sound(0x1e0);
      } else {
        if (who.hits >= 30 || by.gone || by.dead || who.distanceTo(by) > 18) return;
        by.lightning();
        by.damage(35 + Math.floor(Math.random() * 66), who);
        who.tellCliloc(1042534); // Your mount calls down the forces of nature on your opponent.
      }
      // Its whinny.
      who.sound(0xa9);
      item.set('helpsAgain', engine.wallClock() + MOUNT_HELP_WAIT);
    });

    // What is kept of a player goes as they leave.
    onLogout(({ serial }) => {
      blocked.delete(serial);
      hurtMounts.delete(serial);
      swipedFliers.delete(serial);
      summoning.delete(serial);
    });

    // Whoever dies on a mount is put on foot, and what they rode stands beside the body.
    onDeath((victim) => {
      if (mountOf(victim)) dismount(victim);
    });

    provide('mounts', {
      mountOf,
      // A gargoyle in the air counts as mounted, as the moves and the bola ask it ("mounted or flying").
      isMounted: (who: Being) => mountOf(who) !== undefined || flying(who),
      unseatable: (who: Being) => mountOf(who) !== undefined || flying(who) || formFalls(who),
      keptOff,
      inAnimalForm,
      ride,
      dismount,
      recover,
      summonEthereal,
    } satisfies Mounts);
  },
  'Riding: a master gets on a pet that can be ridden, and down again; knocked off, dazed for a while.',
);
