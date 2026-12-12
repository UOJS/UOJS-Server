import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { lieutenantDied, lieutenantOrder } from './_shadowguard.ts';

/**
 * Juo'nar the vile lich, one of Minax's lieutenants on Shadowguard's Roof,
 * from Time of Legends ("You shall burn as Trinsic burned at the hands of the
 * Vile Lich Juo'nar!"; game/features/shadowguard/index.ts). Goes for people on
 * sight, casts spells as a necromancer and a mage does, and plays discord
 * on whom he fights (Musicianship 120, Discordance 80). Every twenty to
 * thirty seconds he draws whom he fights, if they are between two and ten
 * tiles off, to his side. Hurt to three quarters he calls up skeletal
 * dragons, lich lords, wailing banshees and flesh golems. No poison up to
 * lethal harms him; only the last lieutenant of a Roof keeps his loot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

interface Barding {
  inDiscord(target: Being): boolean;
  perform(bard: Being, skill: 'discordance', target: Being): boolean;
}

function drawIn(self: Creature, target: Being): void {
  const distance = self.distanceTo(target);
  if (!target.isPlayer || target.isStaff || target.dead || distance > 10 || distance <= 2) return;
  const due = Number(self.data['nextDraw'] ?? 0);
  if (self.engine.now() < due) return;
  self.data['nextDraw'] = self.engine.now() + 20 + Math.floor(Math.random() * 11);
  for (let i = 0; i < 10; i++) {
    const x = self.x + Math.floor(Math.random() * 3) - 1;
    const y = self.y + Math.floor(Math.random() * 3) - 1;
    const z = self.engine.standableZ({ map: self.map, x, y, z: self.z });
    if (z === undefined || (x === self.x && y === self.y)) continue;
    self.engine.teleport(target, { map: self.map, x, y, z });
    target.effect(0x376a, { speed: 9, duration: 32 });
    target.sound(0x1fe);
    return;
  }
}

function discord(self: Creature, target: Being): void {
  const barding = self.engine.service<Barding>('barding');
  if (!barding || barding.inDiscord(target) || Math.random() >= 0.33) return;
  if (self.engine.now() < Number(self.data['nextDiscord'] ?? 0)) return;
  barding.perform(self, 'discordance', target);
  self.data['nextDiscord'] = self.engine.now() + 5 + Math.random() * 7.5;
}

export default creature('juonar', {
  name: "Juo'nar",
  bodies: [78],
  hue: 0xb87,
  hits: [9500, 10000],
  damage: [17, 21],
  str: 530,
  dex: 113,
  int: 1100,
  stepSeconds: 0.3,
  wrestling: 120,
  tactics: 100,
  skills: {
    'Resisting Spells': 150,
    Magery: 100,
    'Evaluating Intelligence': 100,
    Meditation: 120,
    Necromancy: 120,
    'Spirit Speak': 120,
    Musicianship: 120,
    Discordance: 80,
  },
  resists: {
    physical: [30, 30],
    fire: [30, 30],
    cold: [30, 30],
    poison: [30, 30],
    energy: [30, 30],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  notoriety: 'murderer',
  fame: 32000,
  karma: -32000,
  sound: 412,
  abilities: [castsSpells()],
  loot: lootPack('super boss', 7),
  since: 'tol',
  onThink(self) {
    const target = self.target;
    if (!target || target.dead) return;
    drawIn(self, target);
    discord(self, target);
  },
  onOrder: lieutenantOrder,
  onDeath: (self, _killer, corpse) => lieutenantDied(self, corpse),
});
