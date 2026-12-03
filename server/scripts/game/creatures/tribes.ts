import {
  system,
  type Being,
  type Creature,
  type EraKey,
  type ResistKind,
} from '@uojs/server/scripting';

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
 * - Peoples at war with each other (`OPPOSED`): savages and orcs, terathans
 *   and ophidians; from Mondain's Legacy the fey and the undead; and from
 *   Time of Legends the gray goblins and the green. One of either side that is
 *   nobody's and not already fighting goes for the nearest of the other it
 *   sees within ten tiles, while a player is near enough to see it.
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
/** The peoples at war with each other: two sides each, by kind, and the era the war is from. */
export const OPPOSED: readonly {
  readonly sides: readonly [ReadonlySet<string>, ReadonlySet<string>];
  readonly since?: EraKey;
}[] = [
  { sides: [ORCS, SAVAGES] },
  {
    sides: [
      new Set(['terathanavenger', 'terathandrone', 'terathanmatriarch', 'terathanwarrior']),
      new Set([
        'ophidianarchmage',
        'ophidianknight',
        'ophidianmage',
        'ophidianmatriarch',
        'ophidianwarrior',
      ]),
    ],
  },
  {
    sides: [
      new Set([
        'centaur',
        'etherealwarrior',
        'kirin',
        'lordoaks',
        'pixie',
        'silvani',
        'unicorn',
        'wisp',
        'treefellow',
        'mldryad',
        'satyr',
      ]),
      new Set([
        'ancientlich',
        'bogle',
        'boneknight',
        'bonemagi',
        'darknightcreeper',
        'ghoul',
        'ladyofthesnow',
        'lich',
        'lichlord',
        'mummy',
        'revenantlion',
        'rottingcorpse',
        'shade',
        'shadowknight',
        'skeletaldragon',
        'skeletaldrake',
        'skeletalknight',
        'skeletalmage',
        'skeleton',
        'spectre',
        'wraith',
        'zombie',
      ]),
    ],
    since: 'ml',
  },
  {
    sides: [
      new Set(['graygoblin', 'graygoblinkeeper', 'graygoblinmage']),
      new Set(['greengoblin', 'greengoblinalchemist', 'greengoblinscout']),
    ],
    since: 'tol',
  },
];
/** How near one must see the other side to go for it, and a player must be for it to look. */
const WAR_RANGE = 10;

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

    /** The other side of the war one of this kind is in, in this era, if it is in one. */
    function enemiesOf(kind: string): ReadonlySet<string> | undefined {
      for (const war of OPPOSED) {
        if (war.since && !engine.era.atLeast(war.since)) continue;
        if (war.sides[0].has(kind)) return war.sides[1];
        if (war.sides[1].has(kind)) return war.sides[0];
      }
      return undefined;
    }
    const atWar = (who: Being): boolean =>
      !who.isPlayer && !who.dead && who.masterSerial === undefined && !who.summoned;

    // One at rest goes for the nearest of the other side it can see: looked for about the players, who keep them awake.
    every(2, () => {
      const looked = new Set<number>();
      for (const player of shard.players()) {
        for (const one of engine.beingsNear(player, WAR_RANGE)) {
          if (looked.has(one.serial)) continue;
          looked.add(one.serial);
          if (!atWar(one) || one.fighting) continue;
          const enemies = enemiesOf(one.kind);
          if (!enemies) continue;
          const foe = engine
            .beingsNear(one, WAR_RANGE)
            .filter((other) => enemies.has(other.kind) && atWar(other) && one.lineTo(other))
            .sort((a, b) => one.distanceTo(a) - one.distanceTo(b))[0];
          if (foe) (one as Creature).attack(foe);
        }
      }
    });

    const savageBlow = (target: Being, damage: number): number =>
      BIG_GAME.has(target.kind) ? damage * 3 : damage;

    provide('tribes', { painted, paint, unpaint, savageBlow } satisfies Tribes);
  },
  'The savage tribe and the orcs: savage kin paint and the orcish kin mask that let one pass among them, and their war with each other.',
);
