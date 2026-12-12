import {
  creature,
  lootPack,
  type Ability,
  type Being,
  type Creature,
} from '@uojs/server/scripting';
import { TREASURE_KIND, helpersOf, type NiporailemService } from '../../niporailem.ts';

/**
 * Niporailem the Thief, from Stygian Abyss on: "a Gargoyle thief cursed to
 * guard the tombs", hidden in the Tomb of Kings beyond its east alcove's
 * secret door (game/features/tomb-of-kings/index.ts), where the world's spawns put
 * him. Goes for people on sight. Its body yields 1 meat. By the expansion's
 * own publish (Publish 60) he has three powers:
 *
 * - Fool's Gold: in a fight, every five to fifteen seconds (three, three
 *   times in four, after every other one), he throws a pile of gold at whoever
 *   he fights within twenty tiles and in sight. It lands in their pack, a
 *   hundred stones of it ("To steal my gold? To give it freely!"), and throws
 *   one who rides off their mount. Put down on the ground or into anything
 *   but their own pack, or a quarter of an hour after it was thrown, it is
 *   treasure sand, twenty-five stones (game/creatures/niporailem.ts).
 * - Vengeful Curse: struck by someone beside him, he calls up spectral
 *   armour to defend the tomb, one time in four while above a quarter of his
 *   health and one in ten below it, at most every thirty to sixty seconds and
 *   ten at a time; it goes for the one who struck him, and is gone when he is.
 * - Strangle: the necromancer's spell, cast at whoever he fights every six
 *   to twelve seconds.
 *
 * The cursed metallic knights and mages said to rise when a pile is dropped,
 * or thrown at one hidden, are left out: nothing says what they were. So is
 * the Epiphany armour he was later given, which is of a later year.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const TREASURE = 0x0eef;
const HELPERS = 10;

const roll = (min: number, max: number): number => min + Math.random() * (max - min);

interface Mounts {
  isMounted(who: Being): boolean;
  dismount(rider: Being, options?: { dazedSeconds?: number }): unknown;
}

/** Fool's Gold: a pile of gold thrown into the pack of whoever he fights. */
function foolsGold(): Ability {
  return {
    name: "fool's gold",
    think(self, target) {
      const next = Number(self.data['nextTreasure'] ?? 0);
      const now = self.engine.now();
      if (now < next) return;
      if (target.dead || target.map !== self.map || self.distanceTo(target) > 20) return;
      if (!self.canSee(target)) return;
      throwTreasure(self, target);
      const thrown = Number(self.data['thrown'] ?? 0) + 1;
      self.data['thrown'] = thrown;
      // Three times in four a second one follows quickly, after every other one.
      self.data['nextTreasure'] =
        now + (thrown % 2 === 1 && Math.random() < 0.75 ? 3 : roll(5, 15));
    },
  };
}

function throwTreasure(self: Creature, target: Being): void {
  self.shoot(target, TREASURE);
  self.engine.later(1, () => {
    if (self.gone || target.dead || !target.pack) return;
    const pile = target.pack.add(TREASURE_KIND, 1);
    if (!pile) return;
    target.sound(0x33);
    target.tellCliloc(1112111); // To steal my gold? To give it freely!
    const mounts = self.engine.service<Mounts>('mounts');
    if (mounts?.isMounted(target)) mounts.dismount(target);
    self.engine.service<NiporailemService>('niporailem')?.thrown(pile);
  });
}

/** Vengeful Curse: spectral armour called up to defend the tomb, against one who struck him from beside him. */
function vengefulCurse(): Ability {
  return {
    name: 'vengeful curse',
    hurt(self, by) {
      if (!by || by.dead || by.is(self) || self.distanceTo(by) > 1) return;
      const now = self.engine.now();
      if (now < Number(self.data['nextArmour'] ?? 0)) return;
      const helpers = helpersOf(self);
      if (helpers.length >= HELPERS) return;
      const chance = self.hits > self.hitsMax / 4 ? 0.25 : 0.1;
      if (Math.random() >= chance) return;
      const [made] = self.spawn('spectral armour', { passing: true });
      if (!made) return;
      made.setHome(self, 5);
      made.attack(by);
      self.data['helpers'] = [...helpers.map((one) => one.serial), made.serial];
      self.data['nextArmour'] = now + roll(30, 60);
    },
    death(self) {
      for (const one of helpersOf(self)) self.engine.remove(one);
      self.data['helpers'] = [];
    },
  };
}

/** Strangle, the necromancer's spell, at whoever he fights. */
function strangling(): Ability {
  return {
    name: 'strangle',
    think(self, target) {
      if (self.casting || self.paralyzed) return;
      const pause = Number(self.data['stranglePause'] ?? 6);
      if (!self.ready('strangle', pause)) return;
      self.data['stranglePause'] = roll(6, 12);
      if (self.distanceTo(target) > 10 || !self.canSee(target)) return;
      self.cast('Strangle', { at: target, free: true });
    },
  };
}

const niporailem = creature('niporailem', {
  name: 'Niporailem',
  since: 'sa',
  bodies: [722],
  hits: [10000, 10500],
  damage: [15, 27],
  str: 1000,
  dex: 1200,
  int: 1200,
  stepSeconds: 0.4,
  wrestling: 77,
  tactics: 73,
  skills: {
    'Resisting Spells': 90.6,
    'Evaluating Intelligence': 95,
    Meditation: 25,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  resists: {
    physical: [34, 46],
    fire: [0, 0],
    cold: [31, 49],
    poison: [100, 100],
    energy: [31, 49],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sounds: { idle: 0x649, anger: 0x646, hurt: 0x648, death: 0x647 },
  abilities: [foolsGold(), vengefulCurse(), strangling()],
  loot: [...lootPack('filthy rich', 6), ...lootPack('gems', 6)],
});

export default niporailem;
