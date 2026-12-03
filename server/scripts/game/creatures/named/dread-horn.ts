import { creature, castsSpells, lootPack, poisonBite, type Being } from '@uojs/server/scripting';
import { between, died, dropIf, due, isFoe, near, putOff, random } from './_peerless.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * The Dread Horn, the peerless master of the Twisted Weald, from Mondain's
 * Legacy on (its altar is game/features/peerless/index.ts). Goes for people on
 * sight, casts spells, poisons with its blows (lethal); no poison up to
 * deadly harms it, nor can it be provoked.
 *
 * In a fight, each time it thinks, one time in ten each:
 *
 * - it changes its opponent, at most every five to ten seconds: three times
 *   in four one of those who attacked it, the nearer the likelier (from two
 *   to twelve tiles off, in its sight), and otherwise the player who has
 *   harmed it most within twelve tiles, in its sight; whoever it is (a pet's
 *   master, for a pet) is pulled beside it and poisoned a second later;
 * - it stomps, every minute to a minute and twenty seconds: everyone within
 *   twelve tiles not already reeling loses strength, dexterity and
 *   intelligence for a minute, twenty points less a twentieth of their
 *   Resisting Spells (5.2 for every hundred), but never more than leaves
 *   them one point;
 * - it brings to it, every forty seconds to a minute, a player within twelve
 *   tiles, and poisons them.
 *
 * Its body holds its mane, a tainted mushroom six times in ten, a pet parrot
 * six times in ten, its mangled head and its horn each one time in two, and
 * one time in twenty each its pristine horn, the Dread Flute and Dread's
 * Revenge; with the peerless' shared drops.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const REACH = 12;
const LETHAL = 4;

interface Afflictions {
  curse(
    who: Being,
    stats: readonly ('str' | 'dex' | 'int')[],
    offsets: Readonly<Partial<Record<'str' | 'dex' | 'int', number>>>,
    seconds: number,
  ): boolean;
}

/** What the stomp takes of each stat: twenty less a twentieth of their Resisting Spells, but never more than leaves them one point. */
export function stompLoss(who: Being): { str: number; dex: number; int: number } {
  const malus = Math.abs(Math.trunc(-20 + (who.skill('Resisting Spells') / 100) * 5.2));
  const of = (stat: number): number => Math.max(0, Math.min(malus, stat - 1));
  return { str: of(who.str), dex: of(who.dex), int: of(who.int) };
}

/** The players it might turn on: those who attacked it (a pet's master for a pet). */
function attacker(self: Being, serial: number): Being | undefined {
  const one = self.nearby(REACH).find((who) => who.serial === serial);
  const who = one?.master ?? one;
  return who && who.isPlayer && isFoe(self, who) ? who : undefined;
}

function pull(self: Being, who: Being): void {
  self.engine.teleport(who, near(self, 1));
  who.effect(0x376a, { speed: 9, duration: 32 });
  who.sound(0x1fe);
}

export default creature('dread horn', {
  name: 'a Dread Horn',
  since: 'ml',
  bodies: [257],
  hits: [50000, 50000],
  damage: [21, 28],
  str: 936,
  dex: 632,
  int: 1250,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 90,
  skills: {
    'Resisting Spells': 110,
    Poisoning: 120,
    Magery: 110,
    'Evaluating Intelligence': 110,
    Meditation: 110,
    Spellweaving: 120,
  },
  resists: {
    physical: [40, 55],
    fire: [50, 65],
    cold: [50, 65],
    poison: [65, 75],
    energy: [60, 75],
  },
  damageTypes: { physical: 40, poison: 60 },
  aggroRange: 10,
  poisonImmune: 3,
  fame: 32000,
  karma: -32000,
  treasureLevel: 5,
  carves: { meat: 5, hides: 10 },
  sound: 168,
  abilities: [castsSpells(), poisonBite({ level: LETHAL, chance: 0.5 })],
  loot: [
    arcanistScrolls(1, 3),
    ...lootPack('super boss', 8),
    ...lootPack('low scrolls', 4),
    ...lootPack('medium scrolls', 4),
    ...lootPack('high scrolls', 4),
  ],
  // Who has harmed it, and how much: the most harmful it may turn on.
  onHurt(self, by, amount) {
    const who = by?.master ?? by;
    if (!who?.isPlayer) return;
    const harm = (self.data['harmedBy'] ??= {}) as Record<string, number>;
    harm[who.serial] = (harm[who.serial] ?? 0) + amount;
  },
  onThink(self) {
    if (!self.target) return;
    if (due(self, 'change') && Math.random() < 0.1) {
      let best: Being | undefined;
      const roll = Math.random();
      if (roll < 0.75) {
        for (const serial of self.quarrels.aggressors.keys()) {
          const who = attacker(self, serial);
          if (!who) continue;
          const room = REACH - self.distanceTo(who);
          if (room > 0 && room < REACH - 2 && self.lineTo(who) && roll < room / REACH) {
            best = who;
            break;
          }
        }
      } else {
        let most = 0;
        const harm = (self.data['harmedBy'] ?? {}) as Record<string, number>;
        for (const [serial, amount] of Object.entries(harm)) {
          const who = attacker(self, Number(serial));
          if (who && amount > most && self.distanceTo(who) < REACH && self.lineTo(who)) {
            best = who;
            most = amount;
          }
        }
      }
      if (best) {
        const chosen = best;
        pull(self, chosen);
        self.after(1, () => {
          if (chosen.dead || chosen.gone) return;
          chosen.poison(LETHAL, self);
          chosen.effect(0x374a, { speed: 10, duration: 15 });
          chosen.sound(0x474);
        });
        putOff(self, 'change', between(5, 10));
      }
    }
    if (due(self, 'stomp') && Math.random() < 0.1) {
      const afflictions = self.engine.service<Afflictions>('afflictions');
      for (const who of self.nearby(REACH)) {
        if (!isFoe(self, who)) continue;
        if (Number(who.data['dread horn stomp'] ?? 0) <= self.engine.now()) {
          const loss = stompLoss(who);
          if (afflictions?.curse(who, ['str', 'dex', 'int'], loss, 60))
            who.data['dread horn stomp'] = self.engine.now() + 60;
        }
        who.tellCliloc(1075081); // *Dreadhorns eyes light up, his mouth almost a grin, as he slams one hoof to the ground!*
      }
      self.sound(0x2f3);
      putOff(self, 'stomp', between(60, 80));
    }
    if (due(self, 'bring') && Math.random() < 0.1) {
      const players = self.nearby(REACH).filter((who) => who.isPlayer && isFoe(self, who));
      const who = players[random(players.length)];
      if (who) {
        self.attack(who);
        pull(self, who);
        who.poison(LETHAL, self);
      }
      putOff(self, 'bring', between(40, 60));
    }
  },
  onDeath(self, _killer, corpse) {
    if (corpse) {
      corpse.add('dread horn mane');
      if (Math.random() < 0.6) corpse.add('tainted mushroom');
      if (Math.random() < 0.6) corpse.add('pet parrot');
      if (Math.random() < 0.5) corpse.add('mangled head of dreadhorn');
      if (Math.random() < 0.5) corpse.add('horn of the dreadhorn');
      if (Math.random() < 0.05) corpse.add('pristine dread horn');
      if (Math.random() < 0.05) dropIf(self, corpse, 'dread flute');
      if (Math.random() < 0.05) dropIf(self, corpse, 'dreads revenge');
    }
    died(self, corpse);
  },
});
