import { creature, lootPack } from '@uojs/server/scripting';
import type { Being, Creature } from '@uojs/server/scripting';
import { HAIR, LAYER, between, clothesToCorpse, hue, oneOf, wear } from '../../people/_people.ts';
import { polymorphProblem } from '../../magic/_guises.ts';

/**
 * Barracoon the piper, champion of the Vermin Horde: a pale man in a jester
 * hat and cloak of pink, a green shirt, yellow pants and sandals. Always
 * reckoned a murderer, he goes for anyone near, and sends back whatever is
 * summoned against him, every time. No poison up to deadly harms him.
 *
 * One time in ten that he strikes, is struck or is harmed by a spell, he
 * pipes for his rats: three to six ratmen, ratman archers and ratman mages
 * come beside him and go for whoever it was, unless sixteen are about him
 * already. Six times in ten the player it was is made a ratman for three
 * minutes, got down from their mount and out of the air first: not one
 * already disguised or in another form.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const RATS = ['ratman', 'ratman', 'ratman archer', 'ratman archer', 'ratman mage'] as const;
const RAT_KINDS = new Set(['ratman', 'ratmanarcher', 'ratmanmage']);
const RATMAN = 42;

interface Disguises {
  kind(who: Being): string | undefined;
  polymorph(who: Being, body: number, seconds?: number): void;
}

/** Makes a player a ratman for three minutes, six times in ten. */
function ratify(self: Creature, target: Being): void {
  if (!target.isPlayer || target.dead || Math.random() >= 0.6) return;
  const disguises = self.engine.service<Disguises>('disguises');
  if (!disguises || disguises.kind(target) !== undefined || polymorphProblem(target)) return;
  const mounts = self.engine.service<{
    mountOf(who: Being): unknown;
    dismount(rider: Being): unknown;
  }>('mounts');
  if (mounts?.mountOf(target) !== undefined) mounts.dismount(target);
  if (target.flying) target.setFlying(false);
  if (mounts?.mountOf(target) !== undefined) return;
  disguises.polymorph(target, RATMAN, 180);
}

/** What he does one who strikes him or is struck: a ratman's shape, and his rats. */
function special(self: Creature, target: Being): void {
  ratify(self, target);
  pipe(self, target);
}

function pipe(self: Creature, target: Being): void {
  if (target.dead || Math.random() >= 0.1) return;
  const about = self.engine
    .beingsNear(self, 10)
    .filter((one) => !one.dead && RAT_KINDS.has(one.kind.replaceAll(' ', ''))).length;
  if (about >= 16) return;
  self.sound(0x3d);
  for (let i = between(3, 6); i > 0; i--)
    for (const rat of self.spawn(oneOf(RATS), { passing: true })) rat.attack(target);
}

export default creature('barracoon', {
  name: 'Barracoon',
  bodies: [400],
  hue: 0x83ec,
  hits: [12000, 12000],
  damage: [29, 38],
  str: 354,
  dex: 111,
  int: 628,
  stepSeconds: 0.4,
  wrestling: 121,
  tactics: 119,
  skills: { 'Resisting Spells': 100 },
  armor: 70,
  resists: {
    physical: [65, 75],
    fire: [70, 80],
    cold: [65, 80],
    poison: [70, 75],
    energy: [70, 80],
  },
  aggroRange: 10,
  notoriety: 'murderer',
  poisonImmune: 3,
  dispels: true,
  fame: 22500,
  karma: -22500,
  loot: lootPack('ultra rich', 3),
  onSpawn(self) {
    wear(self, 'fancyShirt', hue.green());
    self.setTitle('the piper');
    wear(self, 'longPants', hue.yellow());
    wear(self, 'jesterHat', between(1201, 1254));
    wear(self, 'cloak', between(1201, 1254));
    wear(self, 'sandals');
    self.dress(HAIR.short, LAYER.hair, { hue: 0x94 });
  },
  onHit(self, target) {
    special(self, target);
  },
  onHurt(self, by) {
    if (by) special(self, by);
  },
  onDeath(self, _killer, corpse) {
    clothesToCorpse(self, corpse);
  },
});
