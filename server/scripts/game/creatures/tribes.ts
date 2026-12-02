import { system, type Being, type Creature, type ResistKind } from '@uojs/server/scripting';

/**
 * The tribes of the wilds: the savages, and the orcs they war with, and how
 * someone may pass among them as one of their own.
 *
 * - Savage kin paint (made by a cook from a tribal berry and an open sack of
 *   flour, creatures/tribal-items.ts) gives whoever wears it a savage's painted body
 *   for about a week, or until it is wiped away with an oil cloth. Savages
 *   do not go for anyone so painted; but one so painted who attacks a savage
 *   has the paint burnt off them, with fifty points of fire, and is fair game
 *   from then on: "Your skin is scorched as the tribal paint burns away!".
 * - An orcish kin mask on the head does as much among orcs: they do not go
 *   for its wearer, and attacking one burns the mask away, with fifty points
 *   of fire.
 * - Savages and orcs are enemies:
 *   a savage that is not already fighting goes for any orc it sees within
 *   ten tiles, and the orc fights back.
 * - Savages strike dragons, drakes, white wyrms, swamp dragons, nightmares
 *   and daemons three times as hard.
 *
 * Offered as "tribes", for the paint's item and the savages' scripts.
 */

export const SAVAGES = new Set(['savage', 'savagerider', 'savageshaman', 'savageridgeback']);
export const ORCS = new Set([
  'orc',
  'orcbomber',
  'orcbrute',
  'orccaptain',
  'orcchopper',
  'orcishlord',
  'orcishmage',
  'orcscout',
  'spawnedorcishlord',
]);
/** What savages strike three times as hard. */
const BIG_GAME = new Set([
  'dragon',
  'whitewyrm',
  'swampdragon',
  'drake',
  'nightmare',
  'hiryu',
  'lesserhiryu',
  'daemon',
]);
/** The bodies of the savage tribe that paint gives a woman and a man. */
export const PAINTED = { female: 184, male: 183 } as const;
const ORCISH_KIN_MASK = 0x141b;
const HELM = 6;
const WEEK = 7 * 24 * 3600 * 1000;

export interface Tribes {
  /** Whether someone bears the savage tribe's paint. */
  painted(who: Being): boolean;
  /** Paints someone as a savage for a week. */
  paint(who: Being): void;
  /** Takes the paint off someone, as an oil cloth or a savage's anger does. */
  unpaint(who: Being): void;
  /** What a savage's blow comes to against what it strikes: three times as hard on big game. */
  savageBlow(target: Being, damage: number): number;
}

export default system(
  'tribes',
  ({ engine, shard, use, provide, every, forbid, onHarm, onLogin, on }) => {
    const painted = (who: Being): boolean =>
      who.isPlayer &&
      typeof who.saved['savagePaint'] === 'number' &&
      (who.saved['savagePaint'] as number) > Date.now();
    const wearsKinMask = (who: Being): boolean =>
      who.isPlayer &&
      who.worn().some(({ thing, layer }) => layer === HELM && thing.graphic === ORCISH_KIN_MASK);

    /** Puts the painted body on someone, with no colour of its own. */
    function showPaint(who: Being): void {
      who.setBody(who.female ? PAINTED.female : PAINTED.male);
      who.setHue(0);
      who.redraw();
    }

    function paint(who: Being): void {
      who.save('savagePaint', Date.now() + WEEK);
      showPaint(who);
    }

    function unpaint(who: Being): void {
      if (who.saved['savagePaint'] === undefined) return;
      who.save('savagePaint', undefined);
      if (who.dead) return;
      who.setBody();
      who.setHue();
      who.redraw();
    }

    const harm = (who: Being, amount: number, by: Being): void => {
      const combat = use<{
        harm(
          target: Being,
          amount: number,
          kinds: Partial<Record<ResistKind, number>>,
          from?: Being,
        ): void;
      }>('combat');
      if (combat) combat.harm(who, amount, { fire: 100 }, by);
      else who.damage(amount, by);
    };

    // A savage leaves those in its paint alone, and an orc those in its mask: they are not its prey (game/creatures/creatures.ts asks).
    forbid('harm', (by, target) => {
      if (by.isPlayer || by.masterSerial !== undefined) return undefined;
      if (SAVAGES.has(by.kind) && painted(target)) return true;
      if (ORCS.has(by.kind) && wearsKinMask(target)) return true;
      return undefined;
    });

    // Whoever goes for one of them in the tribe's guise loses it, painfully.
    onHarm((attacker, target) => {
      if (!attacker.isPlayer || target.isPlayer) return;
      if (SAVAGES.has(target.kind) && painted(attacker)) {
        unpaint(attacker);
        harm(attacker, 50, target);
        attacker.effect(0x36bd, { speed: 20, duration: 10 });
        attacker.sound(0x307);
        attacker.tellCliloc(1040008); // Your skin is scorched as the tribal paint burns away!
      }
      if (ORCS.has(target.kind) && wearsKinMask(attacker)) {
        for (const { thing, layer } of attacker.worn())
          if (layer === HELM && thing.graphic === ORCISH_KIN_MASK) thing.remove();
        harm(attacker, 50, target);
        attacker.effect(0x36bd, { speed: 20, duration: 10 });
        attacker.sound(0x307);
      }
    });

    // The paint shows again as its wearer comes back to the game, or to life; and wears off in about a week.
    onLogin((who) => {
      if (painted(who) && !who.dead) showPaint(who);
      else if (who.saved['savagePaint'] !== undefined) unpaint(who);
    });
    on('player.resurrected', (data) => {
      const who = shard.being(Number(data['serial']));
      if (who && painted(who)) showPaint(who);
    });
    every(60, () => {
      for (const who of shard.players())
        if (who.saved['savagePaint'] !== undefined && !painted(who)) unpaint(who);
    });

    // A savage at rest goes for the nearest orc it can see.
    every(2, () => {
      for (const savage of engine.creaturesOfKind((kind) => SAVAGES.has(kind))) {
        if (
          !SAVAGES.has(savage.kind) ||
          savage.kind === 'savageridgeback' ||
          savage.fighting ||
          savage.dead ||
          savage.masterSerial !== undefined
        )
          continue;
        if (!engine.playerNear(savage, 10)) continue;
        const orc = engine
          .beingsNear(savage, 10)
          .find(
            (other) =>
              ORCS.has(other.kind) &&
              !other.dead &&
              other.masterSerial === undefined &&
              savage.lineTo(other),
          ) as Creature | undefined;
        if (orc) savage.attack(orc);
      }
    });

    const savageBlow = (target: Being, damage: number): number =>
      BIG_GAME.has(target.kind) ? damage * 3 : damage;

    provide('tribes', { painted, paint, unpaint, savageBlow } satisfies Tribes);
  },
  'The savage tribe and the orcs: savage kin paint and the orcish kin mask that let one pass among them, and their war with each other.',
);
