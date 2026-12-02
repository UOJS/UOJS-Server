import { item, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import type { Wrong } from './index.ts';

/**
 * High Seas' revamped Wrong's things (Publish 74; game/features/wrong/index.ts):
 * the prisoners' bedrolls (1022645) and the mysterious tunnels (1152265)
 * some of them hide, soap (1152267), Fezzik's stinking cauldron (1152163)
 * and his maggots' slime (1015246), and the stealables: the Blanket of
 * Darkness (1152304, artifact rarity 8, a bedroll to camp on) and the pieces
 * of a Torture Rack (1152307, artifact rarity 10), stolen as its deed
 * (1152305, 1152306; game/housing/addons.ts places it). And Fezzik's own
 * dish from Publish 83 (12 September 2013), the three tiered cake (1098235):
 * ten slices, each a cake to eat, cut one at a time from the pack.
 */

const wrong = (by: Being): Wrong | undefined => by.engine.service<Wrong>('wrong');
const rarity = (value: number) => (): readonly { cliloc: number; args: string }[] => [
  { cliloc: 1061078, args: String(value) }, // artifact rarity ~1_val~
];
const SLIME_LOOKS = [0x1645, 0x122a, 0x122b, 0x122c, 0x122d, 0x122e, 0x122f] as const;

/** One who steps into a mysterious tunnel comes out where it leads, with their pets. */
function tunnel(thing: Thing, who: Being): void {
  const to = thing.data['to'] as Required<Spot> | undefined;
  if (!who.isPlayer || !to) return;
  const from = { map: who.map, x: who.x, y: who.y, z: who.z };
  if (!who.engine.teleport(who, to)) return;
  who.engine
    .service<{ bringAlong(master: Being, from: Spot): void }>('pets')
    ?.bringAlong(who, from);
}

/** Slime underfoot: a moment of walking only. */
function slimed(thing: Thing, who: Being): void {
  if (!who.isPlayer || who.isStaff || who.dead) return;
  who.setSpeed('walk');
  who.tellCliloc(1152144); // You suddenly find yourself unable to run.
  who.engine.later(1, () => {
    if (who.gone) return;
    who.setSpeed('normal');
    who.tellCliloc(1152145); // You are are free to move again.
  });
  thing.remove();
}

/** A slice of the three tiered cake, from the pack. */
function sliceCake(cake: Thing, by: Being): void {
  if (!by.pack || !cake.isWithin(by.pack)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
  const left = typeof cake.data['pieces'] === 'number' ? cake.data['pieces'] : 10;
  // A slice is a cake to eat, as the game's own cake is.
  by.give(0x09e9, 1);
  if (left <= 1) cake.remove();
  else cake.set('pieces', left - 1);
}

export default [
  item('wrong bedroll east', {
    graphic: 0x0a55,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1022645), // bedroll
    onUse: (thing, by) => wrong(by)?.useBedroll(thing, by),
  }),
  item('wrong bedroll south', {
    graphic: 0x0a56,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1022645), // bedroll
    onUse: (thing, by) => wrong(by)?.useBedroll(thing, by),
  }),
  item('mysterious tunnel', {
    graphic: 0x1b71,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1152265), // mysterious tunnel
    onStep: tunnel,
  }),
  item('soap', {
    graphic: 0x1422,
    hue: 1285,
    since: 'hs',
    onCreate: (thing) => thing.set('cliloc', 1152267), // soap
  }),
  item('stinking cauldron', {
    graphic: 0x142a,
    hue: 363,
    since: 'hs',
    passing: true,
    onCreate: (thing) => thing.set('cliloc', 1152163), // stinking cauldron
  }),
  item('gooey maggot slime', {
    graphic: SLIME_LOOKS[0],
    alsoGraphics: SLIME_LOOKS.slice(1),
    hue: 363,
    since: 'hs',
    passing: true,
    onCreate: (thing) => {
      thing.set('cliloc', 1015246); // Slime
      thing.engine.setGraphic(thing, SLIME_LOOKS[Math.floor(Math.random() * SLIME_LOOKS.length)]!);
    },
    onStep: slimed,
  }),
  item('blanket of darkness', {
    graphic: 0x0a57,
    alsoGraphics: [0x0a55, 0x0a56],
    hue: 2076,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1152304); // Blanket Of Darkness
      thing.set('artifact', true);
      thing.set('weight', 10);
    },
    tooltip: rarity(8),
    onUse: (thing, by) =>
      by.engine
        .service<{ useBedroll(by: Being, bedroll: Thing): void }>('camping')
        ?.useBedroll(by, thing),
  }),
  item('torture rack', {
    graphic: 0x4aab,
    alsoGraphics: [0x4aa3, 0x4aa2, 0x4aa0, 0x4aa1, 0x4aad],
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1152307); // Torture Rack
      thing.set('artifact', true);
    },
    tooltip: rarity(10),
  }),
  item('three tiered cake', {
    graphic: 0x4ba3,
    everyOne: true,
    since: 'hs',
    onCreate: (thing) => {
      thing.set('cliloc', 1098235); // A Three Tiered Cake
      thing.set('pieces', 10);
    },
    onUse: sliceCake,
  }),
];
