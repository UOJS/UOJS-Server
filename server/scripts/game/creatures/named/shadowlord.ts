import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import type { ExploringTheDeep } from '../../features/exploring-the-deep/index.ts';

/**
 * A shadowlord: Astaroth, Faulinei or Nosfentor, risen in the cargo hold of
 * the BMV Ararat when its winch lowers the hatch (Exploring the Deep,
 * Publish 83; game/features/exploring-the-deep/index.ts names it, gives its
 * artifacts and takes it away after three hours). Goes for people on sight,
 * casts as a necromancer-mage.
 *
 * When it strikes or is struck, now and then (one time in ten, not more
 * than once a second), it drains life from everyone within two tiles who
 * may be harmed, 10 to 40 each, and is healed as much; for each it calls up
 * a dark wisp, and each may be thrown about the hold, the likelier the
 * weaker it is. While its dark wisps are within twenty tiles, spells are
 * turned back on their casters. No poison up to lethal harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const deep = (self: Creature): ExploringTheDeep | undefined =>
  self.engine.service<ExploringTheDeep>('exploring-the-deep');

function drainLife(self: Creature): void {
  if (Math.random() >= 0.1 || !self.ready('life drain', 1)) return;
  const victims = self.engine
    .beingsNear(self, 2)
    .filter(
      (one: Being) =>
        !one.is(self) &&
        !one.dead &&
        (one.isPlayer || one.masterSerial !== undefined || one.summoned) &&
        self.engine.forbidden('harm', self, one) === undefined,
    );
  if (victims.length === 0) return;
  for (const victim of victims) {
    victim.effect(0x374a, { speed: 10, duration: 15 });
    victim.sound(0x231);
    victim.tell('You feel the life drain out of you!');
    const drained = 10 + Math.floor(Math.random() * 31);
    self.heal(drained);
    victim.damage(drained, self);
  }
  deep(self)?.drained(self, victims);
}

export default creature('shadowlord', {
  name: 'a shadowlord',
  bodies: [146],
  hue: 0x386,
  hits: [50000, 55000],
  damage: [35, 41],
  str: 1030,
  dex: 1059,
  int: 1172,
  stepSeconds: 0.4,
  wrestling: 113,
  tactics: 113,
  anatomy: 15,
  skills: {
    'Evaluating Intelligence': 140,
    Magery: 120,
    Meditation: 140,
    Necromancy: 120,
    'Spirit Speak': 120,
    'Resisting Spells': 115.1,
  },
  armor: 20,
  resists: {
    physical: [70, 80],
    fire: [70, 80],
    cold: [70, 80],
    poison: [70, 80],
    energy: [70, 80],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  fame: 24000,
  karma: -24000,
  notoriety: 'murderer',
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  sound: 1200,
  sounds: { anger: 0x60e, hurt: 0x610, death: 0x60f },
  abilities: [castsSpells()],
  loot: [...lootPack('super boss', 4), ...lootPack('filthy rich')],
  onThink: (self) => deep(self)?.think(self),
  onHit(self) {
    drainLife(self);
  },
  onHurt(self, by) {
    if (by && by.distanceTo(self) <= 1) drainLife(self);
  },
  since: 'hs',
});
