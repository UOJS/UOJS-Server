import { creature, castsSpells, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { directionTo } from '../../named/_shadowguard.ts';

/** The ghosts each warrior has within reach, so that it offers life only to one who comes into it; and when it may next offer. */
const near = new Map<number, { ghosts: Set<number>; nextAt: number }>();

const karmaOf = (who: Being): number =>
  who.engine.service<{ karmaOf(who: Being): number }>('fame')?.karmaOf(who) ?? 0;

/**
 * A good ghost who comes within four tiles, in its sight, is offered life, as a healer offers it:
 * one not criminal, not a murderer, and of karma above nothing. It offers once in two seconds at most.
 */
function offerLife(self: Creature): void {
  const mine = near.get(self.serial) ?? { ghosts: new Set<number>(), nextAt: 0 };
  near.set(self.serial, mine);
  const ghosts = self.engine
    .beingsNear(self, 4)
    .filter((who) => who.isPlayer && who.dead && who.connected && self.lineTo(who));
  const now = self.engine.now();
  for (const ghost of ghosts) {
    if (mine.ghosts.has(ghost.serial) || ghost.frozen || now < mine.nextAt) continue;
    mine.nextAt = now + 2;
    if (ghost.criminal || ghost.murderer || karmaOf(ghost) <= 0) continue;
    self.face(directionTo(self, ghost));
    ghost.sound(0x1f2);
    ghost.effect(0x376a, { speed: 10, duration: 16 });
    self.engine.offerResurrection(self, ghost, () => {
      if (!ghost.dead || ghost.gone || self.gone) return;
      if (ghost.distanceTo(self) <= 6) self.engine.resurrect(ghost);
    });
  }
  mine.ghosts = new Set(ghosts.map((ghost) => ghost.serial));
}

/** One blow in four it lands saps 20 to 30 of its foe's health, stamina or mana, and takes it for itself. */
function sap(self: Creature, target: Being): void {
  if (Math.random() >= 0.25) return;
  const amount = 20 + Math.floor(Math.random() * 11);
  switch (Math.floor(Math.random() * 3)) {
    case 0:
      target.damage(amount, self);
      self.setHits(Math.min(self.hitsMax, self.hits + amount));
      break;
    case 1:
      target.setStam(Math.max(0, target.stam - amount));
      self.setStam(Math.min(self.stamMax, self.stam + amount));
      break;
    default:
      target.setMana(Math.max(0, target.mana - amount));
      self.setMana(Math.min(self.manaMax, self.mana + amount));
  }
}

/**
 * An ethereal warrior. Goes on sight only for those whose karma is below nothing, casts spells.
 * Its body yields 100 feathers.
 * It is named as the innocent are, and may be fought with no crime in it.
 * It offers life to a good ghost who comes near (one not criminal, not a murderer, of karma
 * above nothing), and one blow in four it lands saps its foe's health, stamina or mana.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ethereal warrior', {
  name: 'an ethereal warrior',
  bodies: [123],
  hits: [352, 471],
  damage: [13, 19],
  str: 686,
  dex: 216,
  int: 401,
  stepSeconds: 0.4,
  wrestling: 99,
  tactics: 95,
  anatomy: 63,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 99.6,
    Meditation: 95.1,
    'Resisting Spells': 95.1,
  },
  armor: 120,
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  notoriety: 'innocent',
  initialInnocent: true,
  carves: { feathers: 100 },
  sounds: { idle: 0x2f8, anger: 0x2f8, attack: 0x2f5, hurt: 0x2f9, death: 0x2f7 },
  abilities: [castsSpells()],
  loot: [...lootPack('rich', 3), ...lootPack('gems')],
  onThink: offerLife,
  onHit(self, target) {
    sap(self, target);
  },
  onDeath(self) {
    near.delete(self.serial);
  },
});
