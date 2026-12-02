import type { Ability, Being, Creature } from '@uojs/server/scripting';
import { BUSHIDO, NINJITSU } from '../combat/_moves.ts';
import { tryStealth } from '../skills/_stealth.ts';

/**
 * Creatures that fight with Bushido or Ninjitsu, from Samurai Empire on: a
 * creature script gives them as abilities, and they ready the moves and
 * cast the abilities through the "moves" system (game/combat/moves.ts), held to what a
 * creature is held to there (it pays the mana, and needs the skill for the
 * moves it is offered here, but is not refused as a player would be).
 *
 *     import { samuraiFighting } from '../../_eastern-fighters.ts';
 *     abilities: [samuraiFighting()],                            // a ronin
 *
 *     import { ninjaFighting, ninjaHides } from '../../_eastern-fighters.ts';
 *     abilities: [ninjaFighting()], onThink: (self) => ninjaHides(self), // an elite ninja
 *     onOrder: (self, what) => what === 'fleeing' && ninjaHides(self, true),
 *
 * Each is asked as the creature thinks with someone to fight. With no move
 * readied, one time in twenty (and not before the wait since the last is
 * up: fifteen seconds at sixty in its skill, eighty-five for a ninja's,
 * thirty above twenty-five or forty, forty-five below):
 *
 * - A samurai with more than fifty Bushido readies a move: Honorable
 *   Execution if its foe has ten hit points or fewer; Momentum Strike half
 *   the time at seventy if more than one foe stands beside it; Lightning
 *   Strike otherwise. Failing that, one time in twenty, it takes a stance
 *   (from twenty-five Bushido): Confidence, Counter Attack from forty,
 *   Evasion from sixty, one of those at random.
 * - A ninja with forty Ninjitsu: one time in twenty calls up a Mirror Image;
 *   otherwise, hidden, readies Backstab (half the time Surprise Attack from
 *   sixty), and in plain sight Focus Attack, Ki Attack from eighty or Death
 *   Strike from eighty-five, at random. And one time in twelve or so (not
 *   within thirty seconds to two minutes of the last) it throws a shuriken
 *   or a fukiya dart from what it carries (game/combat/ninja-weapons.ts).
 *
 * `ninjaHides` is for the creature's own onThink: out of a fight, as it
 * wanders, now and then a ninja hides in a puff of smoke and moves
 * quietly, one time in twenty, one in ten below twenty hit points, one in a
 * hundred when poisoned. And the
 * same while it runs from a fight (its kind's `flees`): the creatures system
 * tells its script "fleeing" as an order each time it runs (creatures.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

interface Moves {
  request(who: Being, id: number): void;
  current(who: Being): number | undefined;
}

const random = (least: number, most: number): number =>
  least + Math.floor(Math.random() * (most - least + 1));
const movesOf = (self: Creature): Moves | undefined => self.engine.service<Moves>('moves');
const time = (self: Creature, key: string): number => Number(self.data[key] ?? 0);

/** How many beside the creature could harm it, for Momentum Strike: more than one is a crowd. */
const crowded = (self: Creature): boolean =>
  self.engine
    .beingsNear(self, 1)
    .filter(
      (other) =>
        !other.is(self) && !other.dead && self.engine.forbidden('harm', other, self) === undefined,
    ).length > 1;

/** How long a samurai or ninja waits before its next move or stance, by its skill. */
const castDelay = (skill: number, best: number, middle: number): number =>
  skill >= best ? 15 : skill > middle ? 30 : 45;

/** A samurai's way of fighting. */
export function samuraiFighting(): Ability {
  return {
    name: 'fights as a samurai',
    think(self, target) {
      const moves = movesOf(self);
      if (!moves || !self.engine.era.atLeast('se')) return;
      const now = self.engine.now();
      const skill = Math.trunc(self.skill('Bushido'));
      if (
        moves.current(self) === undefined &&
        time(self, 'samuraiNextMove') < now &&
        Math.random() < 0.05
      ) {
        let move: number | undefined;
        if (skill > 50) {
          if (target.hits <= 10 && skill >= 25) move = BUSHIDO.honorableExecution;
          else if (skill >= 70 && crowded(self) && Math.random() < 0.5)
            move = BUSHIDO.momentumStrike;
          else move = BUSHIDO.lightningStrike;
        }
        if (move !== undefined) {
          moves.request(self, move);
          self.data['samuraiNextMove'] = now + castDelay(skill, 60, 25);
        }
      } else if (
        !self.casting &&
        time(self, 'samuraiNextStance') < now &&
        Math.random() < 0.05 &&
        skill >= 25
      ) {
        const stances = ['Confidence', 'Counter Attack', 'Evasion'].slice(
          0,
          skill >= 60 ? 3 : skill >= 40 ? 2 : 1,
        );
        const stance = stances[random(0, stances.length - 1)];
        if (stance) self.cast(stance, { at: self });
        self.data['samuraiNextStance'] = now + castDelay(skill, 60, 25);
      }
    },
  };
}

/** A ninja's way of fighting. */
export function ninjaFighting(): Ability {
  return {
    name: 'fights as a ninja',
    think(self, target) {
      const moves = movesOf(self);
      if (!moves || !self.engine.era.atLeast('se')) return;
      const now = self.engine.now();
      const skill = Math.trunc(self.skill('Ninjitsu'));
      if (
        moves.current(self) === undefined &&
        time(self, 'ninjaNextMove') < now &&
        Math.random() < 0.05
      ) {
        if (Math.random() < 0.05) self.cast('Mirror Image', { at: self });
        else {
          let move: number | undefined;
          if (skill >= 40) {
            if (self.hidden)
              move =
                skill >= 60 && Math.random() < 0.5 ? NINJITSU.surpriseAttack : NINJITSU.backstab;
            else
              move = [NINJITSU.focusAttack, NINJITSU.kiAttack, NINJITSU.deathStrike][
                random(0, skill >= 85 ? 2 : skill >= 80 ? 1 : 0)
              ];
          }
          if (move !== undefined) {
            moves.request(self, move);
            self.data['ninjaNextMove'] = now + castDelay(skill, 85, 40);
          }
        }
      }
      if (time(self, 'ninjaNextThrow') < now && Math.random() < 0.08) {
        self.engine
          .service<{ throwAt(by: Being, target: Being): boolean }>('ninja-weapons')
          ?.throwAt(self, target);
        self.data['ninjaNextThrow'] = now + random(30, 120);
      }
    },
  };
}

/** Out of a fight, or running from one (`fleeing`), a ninja now and then hides and moves quietly. For the creature's onThink, and its onOrder "fleeing". */
export function ninjaHides(self: Creature, fleeing = false): void {
  if (self.dead || self.gone || self.hidden || (self.fighting && !fleeing)) return;
  if (!self.engine.era.atLeast('se') || self.engine.now() < self.skillReadyAt) return;
  const chance = self.poisoned ? 0.01 : self.hits < 20 ? 0.1 : 0.05;
  if (Math.random() >= chance) return;
  self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x3728, 0x22f);
  self.hide();
  tryStealth(self);
  self.waitBeforeSkill(10);
}
