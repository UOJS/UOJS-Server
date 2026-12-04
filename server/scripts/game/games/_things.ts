import {
  creature,
  item,
  type Being,
  type CreatureKind,
  type ItemKind,
  type ItemScript,
  type Thing,
  type TooltipLine,
} from '@uojs/server/scripting';

/**
 * A game's own things, made the same way in every game: the gate a run is begun from, the
 * rewards handed over, each saying in its tooltip who earned it, when and for what, and the
 * creatures a game steers itself (its foes, and those on the party's side).
 */

/**
 * What is written on a reward (or a ware) as it is handed over: `g.make` writes who it was given to
 * and the day, and `g.handOver` what it was earned for.
 */
export interface Earned {
  earnedBy?: string;
  earnedOn?: string;
  feat?: string;
}

export interface EarnedWords {
  /** The first line's label: "Earned by" if not said ("Bought by" for a ware). */
  by?: string;
  /** The one line of one handed over before these were written: where it came from. */
  fallback: string;
}

/**
 * The tooltip of a thing a game handed over: a line each for who it was given to, the day and the
 * feat ("~1_val~: ~2_val~", the client's words 1060658 on), only those written. One with nothing
 * written says only where it came from (1042971, its words as they are).
 */
export function earnedTooltip(thing: Thing, words: EarnedWords): TooltipLine[] {
  const d = thing.data as Earned;
  if (!d.earnedBy) return [{ cliloc: 1042971, args: words.fallback }];
  const lines: [string, string][] = [
    [words.by ?? 'Earned by', d.earnedBy],
    ...(d.earnedOn ? ([['On', d.earnedOn]] as [string, string][]) : []),
    ...(d.feat ? ([['For', d.feat]] as [string, string][]) : []),
  ];
  return lines.map(([label, value], i) => ({ cliloc: 1060658 + i, args: `${label}\t${value}` }));
}

/** The look of a thing a game hands over, as the game's data gives it. */
export interface RewardLook {
  kind: string;
  /** Its name with a capital article: "The Keep-Warden's Cloak", "A Survivor's Cloak". */
  name: string;
  graphic: number;
  hue?: number;
}

export interface RewardItemSpec extends EarnedWords {
  /** Worn (or used) as the plain thing of its look (`sameAs` its graphic): true if not said. */
  worn?: boolean;
  /** Blessed as it is made, kept through death: true if not said. */
  blessed?: boolean;
  /** More of the item's own (a use of its own). */
  more?: Partial<ItemScript>;
}

/**
 * A reward's item: named as its data says with the article made small ("the Keep-Warden's
 * Cloak"), of its look, blessed, and saying in its tooltip who earned it (`earnedTooltip`).
 */
export function rewardItem(reward: RewardLook, spec: RewardItemSpec): ItemKind {
  const words: EarnedWords = {
    fallback: spec.fallback,
    ...(spec.by !== undefined ? { by: spec.by } : {}),
  };
  return item(reward.kind, {
    name: reward.name.replace(/^(A|An|The) /, (word) => word.toLowerCase()),
    graphic: reward.graphic,
    ...(reward.hue !== undefined ? { hue: reward.hue } : {}),
    ...(spec.worn !== false ? { sameAs: reward.graphic } : {}),
    ...(spec.blessed !== false
      ? {
          onCreate(thing: Thing) {
            thing.set('blessed', true);
          },
        }
      : {}),
    tooltip: (thing) => earnedTooltip(thing, words),
    ...spec.more,
  });
}

export interface GateItemSpec {
  /** Its name and the words a look at it gives: "the Siege Gate". */
  name: string;
  graphic: number;
  hue?: number;
  /** The game's system: the service whose `useGate` the gate opens. */
  system: string;
  /** How far above or below its tile one may stand on it and open it: 8 if not said; false for any height. */
  height?: number | false;
}

/**
 * A game's gate: double-clicked from up to 3 tiles away, or stood on for a second, it opens the
 * game's window (the game's `useGate`, as `g.useGate` does). Stepping off, or onto it again,
 * before the second is up cancels the step before. With the game not running, it is dark.
 */
export function gateItem(kind: string, spec: GateItemSpec): ItemKind {
  interface Gated {
    useGate(gate: Thing, by: Being): void;
  }
  const game = (thing: Thing): Gated | undefined => thing.engine.service<Gated>(spec.system);
  /** Who has just stepped onto the gate, and which step. */
  const pendingSteps = new WeakMap<Being, object>();
  const height = spec.height ?? 8;
  function openGate(thing: Thing, by: Being): void {
    if (!by.isPlayer) return;
    const mode = game(thing);
    if (mode) mode.useGate(thing, by);
    else by.tell('The gate is dark.');
  }
  return item(kind, {
    name: spec.name,
    graphic: spec.graphic,
    ...(spec.hue !== undefined ? { hue: spec.hue } : {}),
    reach: 3,
    onUse(thing, by) {
      pendingSteps.delete(by);
      openGate(thing, by);
    },
    onStep(thing, by) {
      if (!by.isPlayer || by.dead || !by.connected) return;
      const step = {};
      const mode = game(thing);
      pendingSteps.set(by, step);
      // The gate's window opens only if they are still on its tile a second later.
      by.engine.later(1, () => {
        if (pendingSteps.get(by) !== step) return;
        pendingSteps.delete(by);
        const spot = thing.spot;
        if (
          !spot ||
          !thing.exists ||
          by.gone ||
          by.dead ||
          !by.connected ||
          thing.map !== by.map ||
          by.x !== spot.x ||
          by.y !== spot.y ||
          (height !== false && Math.abs((spot.z ?? 0) - by.z) > height) ||
          game(thing) !== mode
        )
          return;
        openGate(thing, by);
      });
    },
    onLook: () => spec.name,
  });
}

/** The look and voice of a creature of a game's own. */
export interface GameCreatureLook {
  name: string;
  body: number;
  hue?: number;
  sound: number;
}

/**
 * One of a game's foes: a creature stripped to a body, a name, a voice and hit points. It does not
 * fight as creatures do: the game steers it (`steeredBy` its system, as `g.steer` and the steering
 * block expect) and does the harm of its touch, the harm done to it and its death itself: no swing,
 * no corpse, no loot, no fame. Nothing of it is saved.
 */
export function foeCreature(
  kind: string,
  look: GameCreatureLook & { hits: number },
  system: string,
): CreatureKind {
  return creature(kind, {
    name: look.name,
    bodies: [look.body],
    ...(look.hue !== undefined ? { hue: look.hue } : {}),
    sound: look.sound,
    hits: [look.hits, look.hits],
    damage: [1, 1],
    str: 50,
    dex: 50,
    int: 10,
    aggroRange: 0,
    notoriety: 'murderer',
    noKillAwards: true,
    bleedImmune: true,
    poisonImmune: 4,
    fame: 0,
    karma: 0,
    gold: [0, 0],
    loot: [],
    onSpawn(self) {
      self.data['steeredBy'] = system;
    },
  });
}

/**
 * One on the party's side that the game steers (a familiar at a player's heel, an archer built on
 * a wall): blue, nobody's to fight and never harmed, with 100 hit points, dressed as `wears` says.
 */
export function allyCreature(
  kind: string,
  look: GameCreatureLook & {
    hue: number;
    /** Its intelligence: 10 if not said. */
    int?: number;
    wears?: readonly (readonly [graphic: number, layer: number, hue: number])[];
  },
  system: string,
): CreatureKind {
  return creature(kind, {
    name: look.name,
    bodies: [look.body],
    hue: look.hue,
    sound: look.sound,
    hits: [100, 100],
    damage: [1, 1],
    str: 50,
    dex: 50,
    int: look.int ?? 10,
    aggroRange: 0,
    notoriety: 'innocent',
    noKillAwards: true,
    invulnerable: true,
    fame: 0,
    karma: 0,
    gold: [0, 0],
    loot: [],
    ...(look.wears ? { wears: look.wears } : {}),
    onSpawn(self) {
      self.data['steeredBy'] = system;
    },
  });
}
