import { creature, castsSpells, lootPack, type Creature } from '@uojs/server/scripting';
import { between, due, foesNear, harm, putOff, random } from './_sa-bosses.ts';
import { aboard, seaBosses, shipOf, waveShip } from './_sea-bosses.ts';

/**
 * Charybdis, from High Seas (Publish 71, 21 July 2011): called up by her
 * bait where the Oracle of the Sea shows her (game/creatures/sea-bosses.ts).
 * She swims, never walks, fights from eight tiles, and casts.
 *
 * - Every half minute, while she fights, a giant tentacle rises in the sea
 *   by one of her foes within fifteen tiles, twenty-five at most.
 * - Every minute she sinks from sight, lightning striking everyone aboard
 *   her foe's ship (fifty to a hundred, by her health, forty at least), and
 *   three seconds later rises again close by and strikes once more.
 * - Every 45 to 80 seconds she sends a wave at the ship of her foe within
 *   ten tiles: five to fifteen of its hit points, and the ship, stopped, is
 *   carried one step on the wave's way.
 *
 * Dead, her artifacts, body and the rest are game/creatures/sea-bosses.ts's, and her
 * tentacles die with her.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
const TENTACLES_MOST = 25;

function tentacle(self: Creature): void {
  putOff(self, 'tentacle', 30);
  const tentacles = ((self.data['tentacles'] as number[] | undefined) ?? []).filter((serial) =>
    self.nearby(40).some((who) => who.serial === serial && !who.dead),
  );
  self.data['tentacles'] = tentacles;
  if (tentacles.length >= TENTACLES_MOST) return;
  const foes = foesNear(self, 15);
  const foe = foes[random(foes.length)];
  if (!foe) return;
  const at = {
    map: foe.map,
    x: foe.x + between(-4, 4),
    y: foe.y + between(-4, 4),
    z: -5,
  };
  const ground = self.engine.groundAt(at);
  if (
    !ground ||
    !(
      (ground.land >= 0xa8 && ground.land <= 0xab) ||
      ground.land === 0x136 ||
      ground.land === 0x137
    )
  )
    return;
  if (self.engine.houseAt(at)) return;
  const [made] = self.spawn('giant tentacle', { at, passing: true });
  if (!made) return;
  made.setHome(made, 15);
  made.attack(foe);
  self.data['tentacles'] = [...tentacles, made.serial];
}

/** Lightning on everyone aboard her foe's ship, by her health. */
function lightning(self: Creature): void {
  const foe = self.target;
  if (!foe) return;
  const ship = shipOf(self, foe);
  const struck = ship !== undefined ? aboard(self, ship) : [foe];
  for (const who of struck) {
    if (who.dead || who.isStaff || who.is(self)) continue;
    const damage = Math.max(40, between(50, 100) * (self.hits / Math.max(1, self.hitsMax)));
    who.lightning();
    harm(self, who, Math.trunc(damage), { energy: 100 });
  }
}

function dive(self: Creature): void {
  putOff(self, 'dive', 60);
  const foe = self.target;
  if (!foe) return;
  self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x3728, 0x025);
  // Under until when, by the game's clock: a restart in the middle of a dive does not keep her under.
  self.data['diving'] = self.engine.now() + 3;
  lightning(self);
  self.after(3, () => {
    delete self.data['diving'];
    if (self.dead || self.gone) return;
    for (let i = 0; i < 25; i++) {
      const at = { map: self.map, x: foe.x + between(-12, 12), y: foe.y + between(-12, 12), z: -5 };
      const ground = self.engine.groundAt(at);
      if (
        !ground ||
        !(
          (ground.land >= 0xa8 && ground.land <= 0xab) ||
          ground.land === 0x136 ||
          ground.land === 0x137
        )
      )
        continue;
      if (self.engine.houseAt(at) || self.distanceTo(at) > 15) continue;
      self.moveTo(at);
      break;
    }
    self.engine.sparkle({ map: self.map, x: self.x, y: self.y, z: self.z }, 0x3728, 0x026);
    if (!foe.dead) self.attack(foe);
    lightning(self);
  });
}

export default creature('charydbis', {
  name: 'charydbis',
  bodies: [1244],
  hits: [30000, 30000],
  damage: [24, 33],
  str: 560,
  dex: 122,
  int: 133,
  stepSeconds: 0.2,
  wrestling: 121,
  tactics: 122,
  anatomy: 111,
  skills: {
    'Resisting Spells': 172,
    Magery: 137.6,
    'Evaluating Intelligence': 222.2,
    Meditation: 565,
  },
  resists: {
    physical: [70, 80],
    fire: [70, 80],
    cold: [45, 55],
    poison: [80, 90],
    energy: [60, 70],
  },
  damageTypes: { physical: 50, energy: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  swims: true,
  waterOnly: true,
  fame: 32000,
  karma: -32000,
  carves: { meat: 5 },
  sound: 353,
  abilities: [castsSpells()],
  loot: [...lootPack('super boss', 8)],
  since: 'hs',
  onThink(self) {
    if (!self.target || self.target.dead || self.engine.now() < Number(self.data['diving'] ?? 0))
      return;
    if (due(self, 'tentacle')) tentacle(self);
    if (due(self, 'dive')) dive(self);
    if (due(self, 'lash') && waveShip(self, self.target, 10, [5, 15]))
      putOff(self, 'lash', between(45, 80));
  },
  onDeath(self, _killer, corpse) {
    seaBosses(self)?.died(self, corpse);
  },
});
