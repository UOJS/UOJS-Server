import { creature, blink, castsSpells, lootPack, type Creature } from '@uojs/server/scripting';
import { between, due, foesNear, harm, putOff } from './_sa-bosses.ts';
import { seaBosses, unseat } from './_sea-bosses.ts';

/**
 * Corgul the Soulbinder, from High Seas (Publish 68): raised on his island
 * from his altar in Coventus (game/creatures/sea-bosses.ts), with seventy-five
 * of the soulbound about him, and as many again once all those are slain.
 * Goes for people on sight, casts as a necromancer and mage does, and
 * appears beside whoever gets away from him. No poison up to deadly harms
 * him.
 *
 * - Now and then (two minutes apart) a blast at everyone within twelve
 *   tiles: six tenths of their life, ten to seventy-five, and off any
 *   mount or out of the air for ten seconds.
 * - Now and then (one to three minutes apart) a ring of fire spreading
 *   eighteen tiles: a second later a hundred to 150 fire to every player
 *   and pet in it, and half of them bleed.
 * - Drawn off more than fifteen tiles from his place, he goes back there
 *   every two to three minutes.
 * - Tainted life: whoever leeches life from him is hurt instead (1116778).
 *
 * Dead, his artifacts, handbooks, body and the island are game/creatures/sea-bosses.ts's.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const PLACE = { x: 6431, y: 1236, z: 10 } as const;

function blast(self: Creature): void {
  putOff(self, 'blast', 120);
  self.sound(0x2f3);
  for (const who of foesNear(self, 12)) {
    unseat(who, 10);
    const damage = Math.max(10, Math.min(75, who.hits * 0.6));
    harm(self, who, Math.trunc(damage), { physical: 100 });
    if (!who.dead) who.animate(20, 7);
  }
}

function ring(self: Creature): void {
  putOff(self, 'ring', between(60, 180));
  // The ring spreads a tile a tenth of a second, eight flames round each.
  for (let r = 1; r <= 18; r++)
    self.after(r * 0.1, () => {
      for (let i = 0; i < 8; i++) {
        const angle = (i * Math.PI) / 4;
        const at = {
          map: self.map,
          x: self.x + Math.round(Math.cos(angle) * r),
          y: self.y + Math.round(Math.sin(angle) * r),
          z: self.z,
        };
        self.engine.sparkle(at, i % 2 ? 14013 : 14000, i === 0 ? 0x307 : 0);
      }
    });
  const caught = foesNear(self, 18);
  self.after(1, () => {
    const bleeding = self.engine.service<{
      beginBleed(attacker: unknown, target: unknown): boolean;
    }>('weapon-abilities');
    for (const who of caught) {
      if (who.dead) continue;
      harm(self, who, between(100, 150), { fire: 100 });
      if (Math.random() < 0.5) bleeding?.beginBleed(self, who);
    }
  });
}

export default creature('corgul the soul binder', {
  name: 'Corgul the Soulbinder',
  bodies: [76],
  hue: 2076,
  hits: [65000, 65000],
  damage: [19, 24],
  str: 850,
  dex: 143,
  int: 350,
  stepSeconds: 0.2,
  wrestling: 115,
  tactics: 115,
  skills: {
    Magery: 115.5,
    'Evaluating Intelligence': 115.5,
    Meditation: 115.5,
    Necromancy: 115.5,
    'Spirit Speak': 115.5,
  },
  resists: {
    physical: [50, 60],
    fire: [80, 90],
    cold: [85, 95],
    poison: [80, 90],
    energy: [80, 90],
  },
  damageTypes: { physical: 10, fire: 10, cold: 30, poison: 40, energy: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  fame: 25000,
  karma: -25000,
  carves: { meat: 5 },
  sound: 609,
  abilities: [castsSpells(), blink({ every: 30 })],
  loot: [...lootPack('super boss', 6)],
  since: 'hs',
  onSpawn(self) {
    self.data['taintedLife'] = true;
    putOff(self, 'return', between(120, 180));
  },
  onThink(self) {
    if (due(self, 'return')) {
      putOff(self, 'return', between(120, 180));
      const at = { map: self.map, ...PLACE };
      if (self.distanceTo(at) > 15) {
        self.sound(0x1fe);
        self.moveTo(at);
        self.sound(0x1fe);
      }
    }
    // His soulbound all slain, a second wave of them, once.
    const service = seaBosses(self);
    const helpers = service?.helpersOf(self) ?? [];
    if (
      helpers.length > 0 &&
      !self.nearby(60).some((who) => helpers.includes(who.serial) && !who.dead)
    )
      service?.secondWave(self);
    if (!self.target || self.target.dead) return;
    if (due(self, 'blast') && Math.random() < 0.1) blast(self);
    else if (due(self, 'ring') && Math.random() < 0.1) ring(self);
  },
  onDeath(self, _killer, corpse) {
    seaBosses(self)?.died(self, corpse);
  },
});
