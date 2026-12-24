import { item, type Being, type Thing } from '@uojs/server/scripting';

/**
 * What Dungeon Doom is furnished with (game/features/doom/index.ts): the Bell of the Dead, the Gauntlet's way out, the lever puzzle's
 * levers and the lamp room's box, the Gauntlet's traps, the stones that
 * stir in its supply room, daemon bones, the golden skull, and the bones
 * the Dark Father leaves.
 */
interface DoomThings {
  ringBell(bell: Thing, by: Being): void;
  useExitGate(gate: Thing, by: Being): void;
  pullLever(lever: Thing, by: Being): void;
  useLampBox(box: Thing, by: Being): void;
  trapStepped(trap: Thing, who: Being): void;
}
const doom = (by: Being): DoomThings | undefined => by.engine.service<DoomThings>('doom');

const bell = item('bell of the dead', {
  name: 'the Bell of the Dead',
  graphic: 0x091a,
  hue: 0x835,
  onUse: (thing, by) => doom(by)?.ringBell(thing, by),
});
const exitGate = item('doom exit gate', {
  name: 'a moongate',
  graphic: 0x0f6c,
  hue: 0x44e,
  // A moongate asks whoever steps into it, as well as whoever uses it.
  onStep: (thing, who) => (who.isPlayer ? doom(who)?.useExitGate(thing, who) : undefined),
  onUse: (thing, by) => doom(by)?.useExitGate(thing, by),
});
const lever = item('doom lever', {
  name: 'a lever',
  graphic: 0x108e,
  alsoGraphics: [0x108f],
  onUse: (thing, by) => doom(by)?.pullLever(thing, by),
});
const lampBox = item('doom lamp box', {
  name: 'a box',
  graphic: 0x0e80,
  reach: 3,
  onUse: (thing, by) => doom(by)?.useLampBox(thing, by),
});

const stepped = (thing: Thing, who: Being): void => doom(who)?.trapStepped(thing, who);
const traps = [
  item('gauntlet saw trap', {
    name: 'a saw trap',
    graphic: 0x11ac,
    alsoGraphics: [0x11b1],
    onStep: stepped,
  }),
  item('gauntlet spike trap', {
    name: 'a spike trap',
    graphic: 0x119a,
    alsoGraphics: [0x11a0],
    onStep: stepped,
  }),
  item('gauntlet gas trap', {
    name: 'a gas trap',
    graphic: 0x113c,
    alsoGraphics: [0x1147],
    onStep: stepped,
  }),
  item('gauntlet fire column', { name: 'a fire column trap', graphic: 0x1b71, onStep: stepped }),
  item('gauntlet mushroom', { name: 'a mushroom trap', graphic: 0x1125, alsoGraphics: [0x1126] }),
];

/** A stone of the supply room: it takes another look (its `active` graphic) while anyone stands within three tiles. */
const morphStone = item('doom morph stone', { name: 'a stone', graphic: 0x029f });

const daemonBone = item('daemon bone', { name: 'daemon bone', graphic: 0x0f80 });
const goldenSkull = item('golden skull', { name: 'a golden skull', graphic: 0x1ae2, hue: 0x8a5 });
/** What rises from unholy bones. */
const RISEN = [
  'skeleton',
  'zombie',
  'wraith',
  'spectre',
  'ghoul',
  'mummy',
  'bogle',
  'rotting corpse',
  'bone knight',
  'skeletal knight',
  'lich',
  'lich lord',
];
/**
 * Unholy bone, as Neira leaves it (a bone in her hue); the heaps the Dark
 * Father leaves about his attackers (index.ts) are "unholy bones" in one of
 * nine looks. Lying on the ground, it rises five to ten seconds after it is
 * made as one of twelve of the undead, a skeleton to a lich lord, unless a
 * blade destroys it first (index.ts `carve`). Never saved, nor what rises of it.
 */
const unholyBone = item('unholy bone', {
  name: 'unholy bone',
  graphic: 0x0f7e,
  hue: 0x497,
  alsoGraphics: [0x0eca, 0x0ecb, 0x0ecc, 0x0ecd, 0x0ece, 0x0ecf, 0x0ed0, 0x0ed1, 0x0ed2],
  passing: true,
  onCreate(thing) {
    thing.setFixed(true);
    const engine = thing.engine;
    engine.later(5 + Math.floor(Math.random() * 6), () => {
      const at = thing.spot;
      const map = thing.map;
      if (!thing.exists || !at || map === undefined) return;
      thing.remove();
      engine.makeCreature(
        RISEN[Math.floor(Math.random() * RISEN.length)]!.replaceAll(' ', ''),
        { map, x: at.x, y: at.y, z: at.z ?? 0 },
        0,
        undefined,
        // Of the Dark Father's fight, as the bones were: gone at a restart.
        { passing: true },
      );
    });
  },
  onDecay: () => true,
});

export default [
  bell,
  exitGate,
  lever,
  lampBox,
  ...traps,
  morphStone,
  daemonBone,
  goldenSkull,
  unholyBone,
];
