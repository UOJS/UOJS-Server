import { creature, item, lootPack, type Creature } from '@uojs/server/scripting';

/**
 * A vorpal bunny. Fights only when it is attacked.
 * Its body yields 1 meat, 1 hides.
 * It carries five to ten carrots.
 * It does not stay to fight: whenever it takes someone to fight it runs
 * from them for thirty seconds (one time in twenty it stands instead). Three
 * minutes after it appears it digs a tunnel back to its lair: a mysterious
 * rabbit hole opens under it, it stops where it is, and five seconds later
 * it is gone. The hole closes forty seconds after it opens. Its three
 * minutes run on over a restart, and one caught digging by one is gone.
 * From Mondain's Legacy one in five carries brightly colored eggs.
 * It carries a stone statue or bust.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** The hole it digs: never saved, as it would be gone long before a restart. */
const rabbitHole = item('mysterious rabbit hole', {
  name: 'a mysterious rabbit hole',
  graphic: 0x0913,
  hue: 1,
  passing: true,
});

/** When it digs its tunnel, by the game's clock (which runs on over a restart), and whether it has begun. */
const TUNNEL_AT = 'tunnelAt';
const DIGGING = 'digging';

function beginTunnel(self: Creature): void {
  if (self.gone || self.dead || self.data[DIGGING]) return;
  self.data[DIGGING] = true;
  const hole = self.drop('mysterious rabbit hole');
  if (hole) {
    hole.setFixed(true);
    self.engine.later(40, () => hole.exists && hole.remove());
  }
  self.setFrozen(true);
  self.say('* The bunny begins to dig a tunnel back to its underground lair *');
  self.sound(0x247);
  self.engine.later(5, () => !self.gone && self.remove());
}

/** One step away from whom it flees, as it thinks, until its thirty seconds are up. */
function flee(self: Creature): void {
  const from = self.fighting;
  if (!from || self.frozen || self.dead) return;
  if (self.data['fleeFrom'] !== from.serial) {
    // It has taken a new foe: it runs from them, but one time in twenty stands.
    self.data['fleeFrom'] = from.serial;
    self.data['fleeUntil'] = Math.random() < 0.05 ? 0 : self.engine.now() + 30;
  }
  if (self.engine.now() >= Number(self.data['fleeUntil'] ?? 0)) return;
  const dx = Math.sign(self.x - from.x);
  const dy = Math.sign(self.y - from.y);
  const away = DIRECTIONS.findIndex(([x, y]) => x === dx && y === dy);
  if (away < 0) return;
  for (const facing of [away, (away + 1) & 7, (away + 7) & 7]) if (self.step(facing, true)) break;
}

/** The eight ways to step, north first and round by the east. */
const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

const bunny = creature('vorpal bunny', {
  name: 'a vorpal bunny',
  bodies: [205],
  hue: 0x480,
  hits: [2000, 2000],
  damage: [1, 1],
  str: 15,
  dex: 2000,
  int: 1000,
  stepSeconds: 0.2,
  wrestling: 5,
  tactics: 5,
  skills: { 'Resisting Spells': 200 },
  armor: 4,
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, hides: 1 },
  sounds: { attack: 0xc9, hurt: 0xca, death: 0xcb },
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich', 2),
    { item: 0x0c78, amount: [5, 10] }, // carrots
    { item: 'brightly colored eggs', chance: 0.2, since: 'ml' },
    { item: [0x139a, 0x1227, 0x139b, 0x1226, 0x139c, 0x1224, 0x1225, 0x12cb, 0x12ca] },
  ],
  onSpawn(self) {
    self.data[TUNNEL_AT] = self.engine.now() + 180;
    self.after(180, () => beginTunnel(self));
  },
  onRestore(self) {
    // Caught digging: it is gone, as it would have been. Otherwise it digs when it was to.
    if (self.data[DIGGING]) return void self.remove();
    const at = Number(self.data[TUNNEL_AT] ?? self.engine.now() + 180);
    self.after(Math.max(0, at - self.engine.now()), () => beginTunnel(self));
  },
  onThink: flee,
});

export default [rabbitHole, bunny];
