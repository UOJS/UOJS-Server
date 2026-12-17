import {
  blink,
  castsSpells,
  creature,
  fireBreath,
  lootPack,
  poisonBite,
  type Being,
  type Creature,
  type CreatureScript,
} from '@uojs/server/scripting';
import { VOID_KINDS } from '../../../features/void-pool/_data.ts';
import type { VoidPool } from '../../../features/void-pool/index.ts';
import { LAYER } from '../../../people/_people.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * The creatures of High Seas' revamped Covetous (Publish 76, 15 June 2012):
 * the twenty-five of Cora's five armies, which come in waves for the Void
 * Pool and keep the third level (game/features/void-pool/index.ts), and Cora the
 * sorceress herself, and Vela, who gives the pool's rewards in Cove.
 *
 * Each of the armies' creatures is made at a level (a void wave's number,
 * the third level's five to fifteen, sixty for one made otherwise), and grows
 * with it: its skills, resistances and stats a fifteenth of the way to their
 * most for every five levels, its hit points, stamina and mana a sixtieth
 * for each level (game/features/void-pool/ `grow`). It goes for anyone near; those that
 * cast, cast; the lesser oni has Angry Fire (game/creatures/_creature-abilities.ts). What comes for the pool leaves nothing on its body; the third
 * level's leave a rich creature's loot. Killing one is worth no fame or
 * karma.
 *
 * Cora: 35,000 hit points, casts, breathes fire, comes to whoever she
 * fights, drains the mana of those about her (1153114) and now and then
 * lets cracks run out from her in four ways, which drain all the mana of
 * whoever steps on them before they close. Slain, three times in ten one who
 * fought her is given one of Covetous's artifacts.
 */

const pool = (self: Being): VoidPool | undefined => self.engine.service<VoidPool>('void-pool');

const voidCreature = (kind: string): CreatureScript => {
  const def = VOID_KINDS[kind]!;
  return {
    name: def.name,
    bodies: def.bodies,
    ...(def.hue !== undefined ? { hue: def.hue } : {}),
    hits: [123, 160],
    damage: [5, 15],
    str: 95,
    dex: 95,
    int: def.mage ? 95 : 1,
    stepSeconds: 0.2,
    wrestling: 42,
    tactics: 42,
    anatomy: 42,
    skills: {
      'Resisting Spells': 42,
      ...(def.mage ? { Magery: 42, 'Evaluating Intelligence': 42, Meditation: 42 } : {}),
    },
    resists: {
      physical: [20, 30],
      fire: [20, 30],
      cold: [20, 30],
      poison: [20, 30],
      energy: [20, 30],
    },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    ...(def.sound !== undefined ? { sound: def.sound } : {}),
    ...(kind === 'covetousrevenant' ? { notoriety: 'murderer' as const } : {}),
    ...(def.poison ? { poisonImmune: 4, bleedImmune: true, treasureLevel: 5 } : {}),
    fame: 0,
    karma: 0,
    abilities: [
      ...(def.mage ? [castsSpells()] : []),
      ...(def.poison ? [poisonBite({ chance: 0.75, level: 4 })] : []),
      ...(kind === 'lesseroni' ? [library('AngryFire')] : []),
    ],
    loot: [...lootPack('rich')],
    since: 'hs',
    onSpawn(self: Creature) {
      if (def.hues) self.setHue(def.hues[Math.floor(Math.random() * def.hues.length)]!);
      if (kind === 'covetousrevenant') {
        self.dress(0x2683, LAYER.outerTorso, { hue: 0x4001 }); // a shroud
        self.dress(0x170b, LAYER.shoes, { hue: 0x4001 });
      }
      // Grown to its level once whoever made it has said what that is.
      self.after(0.5, () => pool(self)?.grow(self));
    },
    onDeath(self, killer, corpse) {
      pool(self)?.died(self, corpse, killer);
    },
  };
};

export default [
  ...Object.keys(VOID_KINDS).map((kind) => creature(kind, voidCreature(kind))),
  creature('cora the sorceress', {
    name: 'Cora the sorceress',
    bodies: [401],
    hits: [35000, 35000],
    damage: [17, 25],
    str: 929,
    dex: 125,
    int: 925,
    stepSeconds: 0.1,
    wrestling: 110,
    tactics: 110,
    anatomy: 109,
    skills: { 'Resisting Spells': 110, Magery: 109, 'Evaluating Intelligence': 109 },
    resists: {
      physical: [52, 67],
      fire: [51, 68],
      cold: [51, 69],
      poison: [51, 70],
      energy: [50, 68],
    },
    damageTypes: { physical: 50, energy: 50 },
    aggroRange: 10,
    flees: 0.2,
    fleesByChance: true,
    sounds: { death: 0x316 },
    notoriety: 'murderer',
    fame: 32000,
    karma: -32000,
    since: 'hs',
    abilities: [castsSpells(), fireBreath(), blink({ every: 45, beyond: 2 })],
    loot: [...lootPack('ultra rich', 3), ...lootPack('super boss', 3)],
    onSpawn(self) {
      self.dress(0x2045, LAYER.hair, { hue: 452 });
      self.dress(0x2d25, LAYER.twoHanded, { hue: 1971 }); // a wild staff
      self.dress(0x1711, LAYER.shoes, { hue: 1910 });
      self.dress(0x13be, LAYER.pants, { hue: 1936 });
      self.dress(0x13c6, LAYER.gloves, { hue: 1910 });
      self.dress(0x1c0a, LAYER.innerTorso, { hue: 1947 }); // a leather bustier
    },
    onThink(self) {
      pool(self)?.coraThinks(self);
    },
    onDeath(self, killer, corpse) {
      pool(self)?.died(self, corpse, killer);
    },
  }),
  creature('vela the sorceress', {
    name: 'Vela the sorceress',
    bodies: [401],
    hits: [110, 110],
    damage: [1, 2],
    str: 110,
    dex: 100,
    int: 1000,
    stepSeconds: 2,
    wrestling: 0,
    aggroRange: 0,
    invulnerable: true,
    notoriety: 'innocent',
    since: 'hs',
    onSpawn(self) {
      self.setFrozen(true);
      self.dress(0x203c, LAYER.hair, { hue: 0x46d });
      self.dress(0x1efd, LAYER.shirt, { hue: 1928 }); // a fancy shirt
      self.dress(0x13cb, LAYER.pants, { hue: 1928 }); // leather legs
      self.dress(0x1711, LAYER.shoes, { hue: 1917 }); // thigh boots
    },
    // Held where she stands, which is not saved: held again after a restart.
    onRestore(self) {
      self.setFrozen(true);
    },
    onUse(self, by) {
      pool(self)?.showRewards(by, self);
    },
  }),
];
