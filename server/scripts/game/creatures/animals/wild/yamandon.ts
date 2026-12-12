import { creature, lootPack, type Being, type Creature } from '@uojs/server/scripting';
import { roll } from '../../_tokuno-creatures.ts';

/**
 * A yamandon, of Tokuno, from Samurai Empire on. Goes for people on sight.
 * No poison up to lethal harms it, and half its blows poison, deadly or
 * lethal at even odds. Its body yields 20 hides; it carries two eggs.
 *
 * Its counter: struck by a blow or harmed by a spell
 * (told it by the creature-reactions system), one time in five it rears and
 * spits poison about whoever struck it, or about that one's master if it is
 * a pet whose master is within eighteen tiles: everyone within eight tiles
 * of them that it may harm (players, and creatures that are someone's or
 * summoned) takes 20 to 25 harm that nothing resists, and lethal poison.
 *
 * What is left out: sparing a creature that a bard has provoked into
 * attacking it, which this server's provocation does not mark; and the
 * bonsai seed half carry, which this server's plants do not have. It makes
 * Double Strikes of its own (game/creatures/_creature-moves.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

function counter(self: Creature, attacker: Being): void {
  if (Math.random() >= 0.2) return;
  const master = attacker.isPlayer ? undefined : attacker.master;
  const target =
    master && master.map === self.map && self.distanceTo(master) <= 18 ? master : attacker;
  self.animate(10, 4);
  const struck = self.engine
    .beingsNear(target, 8)
    .filter(
      (who) =>
        !who.is(self) &&
        !who.dead &&
        (who.isPlayer || who.masterSerial !== undefined || who.summoned) &&
        self.engine.forbidden('harm', self, who) === undefined,
    );
  for (const who of struck) {
    self.engine.harmed(self, who);
    who.damage(roll(20, 25), self);
    self.engine.glow(who, 0x36bd, 1, 10, 0);
    who.poison(4, self);
  }
}

export default creature('yamandon', {
  name: 'a yamandon',
  bodies: [249],
  hits: [1601, 1800],
  damage: [19, 35],
  str: 858,
  dex: 308,
  int: 108,
  stepSeconds: 0.4,
  wrestling: 123,
  tactics: 125,
  anatomy: 123,
  skills: { 'Resisting Spells': 125.1, Poisoning: 130.1 },
  resists: {
    physical: [65, 85],
    fire: [70, 90],
    cold: [50, 70],
    poison: [50, 70],
    energy: [50, 70],
  },
  damageTypes: { physical: 70, poison: 20, energy: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { hides: 20 },
  sounds: { idle: 0x4ed, anger: 0x4ee, attack: 0x4ec, hurt: 0x4ef, death: 0x4eb },
  since: 'se',
  loot: [
    ...lootPack('ultra rich'),
    ...lootPack('filthy rich', 2),
    ...lootPack('gems', 6),
    { item: 0x09b5, amount: 2 }, // eggs
  ],
  abilities: [
    {
      name: 'poison bite',
      poisonLevel: 4,
      hit(self, target) {
        if (Math.random() < 0.5) target.poison(Math.random() < 0.5 ? 3 : 4, self);
      },
    },
  ],
  onOrder(self, what, about) {
    if (about && (what === 'got melee attack' || what === 'damaged by spell')) counter(self, about);
  },
});
