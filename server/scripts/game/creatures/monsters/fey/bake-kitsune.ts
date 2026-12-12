import { creature, castsSpells, lootPack, type Creature } from '@uojs/server/scripting';
import { growHair, hue, LAYER, MEN, oneOf, WOMEN } from '../../../people/_people.ts';
import { rage } from '../../_monster-abilities.ts';

/**
 * A bake kitsune, of Tokuno, from Samurai Empire on. Goes for people on
 * sight, casts spells. It can be tamed, by a tamer of 80.7 or better. Its
 * body yields 5 meat, 30 hides.
 *
 * Its disguise: when a fight is over, one time in two, a wild one takes a
 * human shape fifteen to thirty seconds later, if it has not been drawn into
 * another (and it is not waiting to already): a man or a woman of a name of their own (the disguise's title,
 * "the mystic llama herder", is not shown, its click and property titles
 * being off), with a skin, hair and a beard of human colours, a robe and
 * shoes, sandals, boots or thigh boots; with a puff of smoke. Seventy-five
 * seconds later, or when it dies, it is a fox again, of the colour it was
 * (and of its own name, unless a master has named it since): its body lies
 * as a bake kitsune's. Those seventy-five seconds run on over a restart; a
 * disguise that was only on its way is forgotten.
 *
 * Its Rage bleeds its foe (game/creatures/_monster-abilities.ts).
 *
 * Left out: the bonsai seed one in four carries, which this server's plants
 * do not have.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */

const NAME = 'a bake kitsune';
const BODY = 246;
const SHOES = [0x170f, 0x170b, 0x170d, 0x1711] as const;
/** Disguised, until when by the game's clock (which runs on over a restart). */
const DISGUISED = 'disguised';
const DISGUISE_SECONDS = 75;
/** A disguise is on its way: no second one is begun meanwhile. */
const PENDING = 'disguisePending';
/** The colour it had as a fox, to have again. */
const OWN_HUE = 'ownHue';
/** The name its disguise gave it: one tamed meanwhile and named by its master keeps that name. */
const ALIAS = 'disguiseName';
const WAS_FIGHTING = 'wasFighting';
/** What the disguise puts on, and takes off again. */
const DISGUISE_LAYERS: ReadonlySet<number> = new Set([
  LAYER.hair,
  LAYER.facialHair,
  LAYER.shoes,
  LAYER.outerTorso,
]);

function disguise(self: Creature): void {
  delete self.data[PENDING];
  if (
    self.dead ||
    self.gone ||
    self.fighting ||
    self.data[DISGUISED] ||
    self.masterSerial !== undefined
  )
    return;
  self.effect(0x376a, { speed: 8, duration: 32 });
  self.sound(0x1fe);
  const female = Math.random() < 0.5;
  self.setBody(female ? 401 : 400);
  self.rename(oneOf(female ? WOMEN : MEN));
  self.data[ALIAS] = self.name;
  self.data[OWN_HUE] = self.hue;
  self.setHue(hue.skin());
  growHair(self, { beard: 0.5 });
  self.dress(oneOf(SHOES), LAYER.shoes, { hue: hue.neutral() });
  self.dress(0x1f03, LAYER.outerTorso, { hue: hue.nondyed() });
  self.data[DISGUISED] = self.engine.now() + DISGUISE_SECONDS;
  self.redraw();
  self.after(DISGUISE_SECONDS, () => removeDisguise(self));
}

function removeDisguise(self: Creature): void {
  if (!self.data[DISGUISED]) return;
  delete self.data[DISGUISED];
  for (const { thing, layer } of self.worn()) if (DISGUISE_LAYERS.has(layer)) thing.remove();
  if (self.name === self.data[ALIAS]) self.rename(NAME);
  delete self.data[ALIAS];
  const own = self.data[OWN_HUE];
  self.setHue(typeof own === 'number' ? own : 0);
  delete self.data[OWN_HUE];
  self.setBody(BODY);
  self.redraw();
}

export default creature('bake kitsune', {
  name: NAME,
  bodies: [BODY],
  hits: [301, 350],
  damage: [15, 22],
  str: 196,
  dex: 136,
  int: 401,
  stepSeconds: 0.4,
  wrestling: 53,
  tactics: 80,
  skills: { 'Evaluating Intelligence': 85.1, Magery: 85.1, 'Resisting Spells': 90.1 },
  resists: {
    physical: [40, 60],
    fire: [70, 90],
    cold: [40, 60],
    poison: [40, 60],
    energy: [40, 60],
  },
  damageTypes: { physical: 70, energy: 30 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 80.7,
  petSlots: 2,
  carves: { meat: 5, hides: 30 },
  sounds: { idle: 0x4dd, anger: 0x4de, attack: 0x4dc, hurt: 0x4df, death: 0x4db },
  since: 'se',
  abilities: [castsSpells(), rage()],
  loot: [...lootPack('filthy rich'), ...lootPack('rich'), ...lootPack('medium scrolls', 2)],
  // As a fight ends: a wild one may take a human shape a while later.
  onThink(self) {
    const fighting = self.fighting !== undefined;
    if (fighting) self.data[WAS_FIGHTING] = true;
    else if (self.data[WAS_FIGHTING]) {
      delete self.data[WAS_FIGHTING];
      if (
        !self.data[DISGUISED] &&
        !self.data[PENDING] &&
        self.masterSerial === undefined &&
        Math.random() < 0.5
      ) {
        self.data[PENDING] = true;
        self.after(15 + Math.floor(Math.random() * 16), () => disguise(self));
      }
    }
  },
  onRestore(self) {
    delete self.data[PENDING];
    delete self.data[WAS_FIGHTING];
    const until = self.data[DISGUISED];
    if (!until) return;
    const left = typeof until === 'number' ? until - self.engine.now() : 0;
    if (left <= 0) removeDisguise(self);
    else self.after(left, () => removeDisguise(self));
  },
  onDeath(self, _killer, corpse) {
    if (!self.data[DISGUISED]) return;
    removeDisguise(self);
    if (corpse?.spot) {
      corpse.setAmount(BODY);
      corpse.setHue(self.hue);
      corpse.place({ ...corpse.spot, map: corpse.map ?? self.map });
    }
  },
});
