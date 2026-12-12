import {
  creature,
  castsSpells,
  lootPack,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
} from '@uojs/server/scripting';
import { arcanistScrolls } from '../../named/_arcanist-scrolls.ts';

/** How long a pool of its ooze lies, and when it dries, in seconds. */
const OOZE_LASTS = 35,
  OOZE_DRIES = 30;

interface Combat {
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<ResistKind, number>>,
    from?: Being,
  ): void;
}

/**
 * As it is hurt, four times in a hundred it spills one to three pools of infernal ooze about it,
 * within two tiles: each second each burns the players, and the creatures players own, who stand
 * in it, for 6 to 10 of poison (the pool's own), drying at thirty seconds and gone at thirty-five.
 */
function spillOoze(self: Creature): void {
  const engine = self.engine;
  const count = 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < count; i++) {
    let at: Required<Spot> = { map: self.map, x: self.x, y: self.y, z: self.z };
    for (let tries = 0; tries < 10; tries++) {
      const spot = {
        map: at.map,
        x: self.x + Math.floor(Math.random() * 5) - 2,
        y: self.y + Math.floor(Math.random() * 5) - 2,
        z: at.z,
      };
      const z = engine.standableZ(spot);
      if (z === undefined) continue;
      at = { ...spot, z };
      break;
    }
    const pool = self.drop('infernal ooze');
    if (!pool) continue;
    pool.place(at);
    const harm = 6 + Math.floor(Math.random() * 5);
    let age = 0;
    const tick = (): void => {
      if (!pool.exists) return;
      age += 1;
      if (age >= OOZE_LASTS) {
        pool.remove();
        return;
      }
      if (age === OOZE_DRIES) engine.setGraphic(pool, 0x122b);
      for (const who of engine.beingsNear(at, 0)) {
        if (who.dead || who.isStaff || !(who.isPlayer || who.master?.isPlayer)) continue;
        engine
          .service<Combat>('combat')
          ?.harm(who, harm, { poison: 100 }, self.gone ? undefined : self);
      }
      engine.later(1, tick);
    };
    engine.later(1, tick);
  }
}

/**
 * An interred grizzle, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Hurt, four times in a hundred it spills one to three pools of infernal ooze about it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('interred grizzle', {
  name: 'an interred grizzle',
  since: 'ml',
  bodies: [259],
  hits: [1500, 1500],
  damage: [16, 19],
  str: 476,
  dex: 226,
  int: 826,
  stepSeconds: 0.4,
  wrestling: 107,
  tactics: 105,
  anatomy: 0,
  skills: {
    Meditation: 80.9,
    'Evaluating Intelligence': 75.9,
    Magery: 86.7,
    Poisoning: 0,
    'Resisting Spells': 83.8,
  },
  resists: {
    physical: [35, 55],
    fire: [20, 65],
    cold: [55, 80],
    poison: [20, 35],
    energy: [60, 80],
  },
  damageTypes: { physical: 30, fire: 70 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x582, anger: 0x581, attack: 0x580, hurt: 0x583, death: 0x584 },
  abilities: [castsSpells()],
  loot: [arcanistScrolls(0, 1), ...lootPack('filthy rich')],
  onHurt(self) {
    if (Math.random() < 0.04) spillOoze(self);
  },
});
