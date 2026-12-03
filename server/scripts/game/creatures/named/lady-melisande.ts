import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import {
  auraOfNausea,
  between,
  died,
  dropIf,
  due,
  helper,
  near,
  peerless,
  putOff,
  random,
  sayCliloc,
} from './_peerless.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Lady Melisande, the peerless master of the Blighted Grove, from Mondain's
 * Legacy on (her altar is game/features/peerless/index.ts). Goes for people on
 * sight and casts as a necromancer-mage; no poison harms her.
 *
 * Four enslaved satyrs come with her, a second after she does. Once, below
 * half her health (one time in twenty as she thinks), a twisted satyr
 * scrambles onto the branch beside each of the first four fighters and
 * attacks them. Between a fortieth and a tenth of her health she takes life:
 * every fifteen seconds to a minute she drinks half the hit points of
 * whoever she fights (a sixth of a creature's) into her own. Above half her
 * health she mocks them every two to five seconds. Her Aura of Nausea
 * overwhelms those within four tiles of her now and then. She keeps to her
 * branches: no lower than ten below the ground. As she falls, a reaper, an
 * insane dryad and a stone harpy come out of the tree.
 *
 * Her body holds the diseased bark and an eternally corrupt tree, four to
 * eleven bottles of her fermented wine, a pet parrot six times in ten, and
 * nearly one time in four one of her hair dye, her corroded hatchet or an
 * albino squirrel imprisoned in crystal; with the peerless' shared drops.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lady melisande', {
  name: 'a lady melisande',
  since: 'ml',
  bodies: [258],
  hits: [100000, 100000],
  damage: [11, 18],
  str: 700,
  dex: 350,
  int: 1600,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 103,
  skills: {
    'Resisting Spells': 120,
    Magery: 120,
    'Evaluating Intelligence': 120,
    Meditation: 120,
    Necromancy: 120,
    'Spirit Speak': 120,
  },
  armor: 50,
  resists: {
    physical: [40, 60],
    fire: [40, 50],
    cold: [55, 65],
    poison: [70, 75],
    energy: [70, 80],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  poisonImmune: 4,
  fame: 25000,
  karma: -25000,
  treasureLevel: 5,
  sound: 451,
  abilities: [castsSpells()],
  loot: [arcanistScrolls(0, 1), ...lootPack('super boss', 8), { item: 'pet parrot', chance: 0.1 }],
  onSpawn(self) {
    self.after(1, () => {
      for (const [x, y, z] of [
        [6485, 945, 19],
        [6486, 948, 22],
        [6487, 945, 17],
        [6488, 947, 23],
      ] as const)
        helper(self, 'enslaved satyr', { map: self.map, x, y, z });
    });
  },
  onThink(self) {
    const target = self.target;
    if (!target || target.dead) return;
    // Take Life, between a fortieth and a tenth of her health.
    const share = self.hits / self.hitsMax;
    if (share <= 0.1 && share >= 0.025 && due(self, 'take life') && self.lineTo(target)) {
      self.heal(Math.trunc(target.hits / (target.isPlayer ? 2 : 6)));
      self.effect(0x376a, { speed: 9, duration: 32 });
      self.sound(0x1f2);
      sayCliloc(self, 1075117); // Muahahaha!  Your life essence is MINE!
      sayCliloc(self, 1075120); // An unholy aura surrounds Lady Melisande as her wounds begin to close.
      putOff(self, 'take life', 15 + Math.random() * 45);
    }
    if (share > 0.5 && due(self, 'taunt')) {
      sayCliloc(self, between(1075102, 1075115)); // Muahahahaha!  I'll feast on your flesh.
      putOff(self, 'taunt', 2 + Math.random() * 3);
    }
    auraOfNausea(self);
    // A satyr beside each of the first four fighters, once, below half her health.
    if (peerless(self)?.waveDue(self, 1, 0.05) === true) {
      const fighters = peerless(self)?.fighters(self) ?? [];
      // One no altar called has four about it.
      if (peerless(self)?.altarOf(self) === undefined) {
        for (let i = 0; i < 4; i++) helper(self, 'enslaved satyr', near(self, 4));
        return;
      }
      for (const fighter of fighters.slice(0, 4)) {
        if (fighter.dead || fighter.map !== self.map) continue;
        helper(self, 'enslaved satyr', near(self, 2, fighter), fighter);
        fighter.tellCliloc(1075116); // A twisted satyr scrambles onto the branch beside you and attacks!
      }
    }
  },
  onDeath(self, _killer, corpse) {
    // Out of the tree, as she falls.
    helper(self, 'reaper', { map: self.map, x: 6490, y: 948, z: 19 });
    helper(self, 'insane dryad', { map: self.map, x: 6497, y: 946, z: 17 });
    helper(self, 'stone harpy', { map: self.map, x: 6511, y: 946, z: 28 });
    sayCliloc(self, 1075118); // Noooooo!  You shall never defeat me.  Even if I should fall, my tree will sustain me and I will rise again.
    if (corpse) {
      corpse.add('diseased bark');
      corpse.add('eternally corrupt tree');
      for (let i = 0, n = between(4, 11); i < n; i++)
        corpse.add('melisandes fermented wine', 1, { apart: true });
      if (Math.random() < 0.6) corpse.add('pet parrot');
      if (Math.random() < 0.2225) {
        const pick = random(3);
        if (pick === 0) corpse.add('melisandes hair dye');
        else if (pick === 1) dropIf(self, corpse, 'melisandes corroded hatchet');
        else corpse.add('albino squirrel imprisoned in crystal');
      }
    }
    died(self, corpse);
  },
});
