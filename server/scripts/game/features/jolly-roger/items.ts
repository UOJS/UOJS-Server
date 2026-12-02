import { item, type ItemScript, type Thing, type TooltipLine } from '@uojs/server/scripting';
import type { JollyRoger } from './index.ts';

/**
 * Jolly Roger's things (Endless Journey, Publish 107; game/features/jolly-roger/index.ts
 * places those that stand in the world and says what each does):
 *
 * - **A mysterious fragment** (1159025), of one of the eight shrines'
 *   colours, from a treasure map's chest: read, "The item appears to be the
 *   jagged fragment of a larger piece" (1159027); laid on its shrine's floor
 *   it sinks, towards the next shrine battle there.
 * - **The Tabard of Virtue** ("Tabard of ~1_VIRTUE~", 1159369), for every
 *   race, coloured and named for its virtue; and **the Cloak of the
 *   Virtuous** (1159340), for humans and elves. Artifacts, both, at three
 *   stones.
 * - **The Sheet Music for Stones** (1159343), blessed, from Sherry's
 *   strongbox: read, and a lute picked after tuned to Stones (1159413).
 * - **Admiral Jack's book** by his wreck (a book, 1123597, of 1150) and **his
 *   corpse** (1126303), Forensic Evaluation's to read.
 * - **Sherry's lutes**, each tuned to a note, and **her strongbox** with its
 *   musical lock, in Castle British.
 * - **The trap doors** of Castle Sallé Dacil, the secret one in Ilshenar and
 *   the castle's own back out; **the sandalwood box** (1159355), the
 *   Forgotten King's gift, in its hall.
 * - **The ways into and out of the Well of Souls**, unseen: the whirlpool at
 *   Iver's Rounding's edge and the Well's own way back to Ilshenar; and **the
 *   Ankh of Sacrifice** in the Well, in two parts, where the tabard is claimed.
 */

const jr = (thing: Thing): JollyRoger | undefined =>
  thing.engine.service<JollyRoger>('jolly-roger');

/** A thing named by the client's words, of Endless Journey. */
function named(key: string, graphic: number, cliloc: number, more: Partial<ItemScript> = {}) {
  return item(key, {
    graphic,
    since: 'ej',
    ...more,
    onCreate(thing) {
      thing.set('cliloc', cliloc);
      if (more.hue !== undefined) thing.setHue(more.hue);
      more.onCreate?.(thing);
    },
    onLook: (thing) =>
      (thing.data['nameLine'] as TooltipLine | undefined) ?? {
        cliloc: Number(thing.data['cliloc'] ?? cliloc),
      },
  });
}

export default [
  named('mysterious fragment', 0x1f13, 1159025, {
    onCreate(thing) {
      thing.setHue(jr(thing)?.fragmentHue() ?? 1916);
    },
    onUse: (thing, by) => jr(thing)?.readFragment(thing, by),
    onDrop: (thing, by) => jr(thing)?.fragmentLaid(thing, by),
  }),
  named('tabard of virtue', 0xa412, 1159367, {
    gargoyles: true,
    onCreate(thing) {
      thing.set('artifact', true);
      thing.set('weight', 3);
    },
  }),
  named('cloak of the virtuous', 0xa413, 1159340, {
    gargoyles: false,
    onCreate(thing) {
      thing.set('artifact', true);
      thing.set('weight', 3);
    },
  }),
  named('sheet music for stones', 0xebf, 1159343, {
    onCreate(thing) {
      thing.set('blessed', true);
    },
    onUse: (thing, by) => jr(thing)?.readMusic(thing, by),
  }),
  named('shipwreck book', 0xff4, 1123597, {
    hue: 1150,
    onUse: (thing, by) => jr(thing)?.readWreckBook(thing, by),
  }),
  named('admiral jacks corpse', 0xa52b, 1126303),
  item('sherry lute', {
    graphic: 0xeb3,
    name: 'a lute',
    since: 'ej',
    onUse: (thing, by) => jr(thing)?.strum(thing, by),
  }),
  item('sherry strongbox', {
    graphic: 0xe80,
    name: 'a strongbox',
    since: 'ej',
    onUse: (thing, by) => jr(thing)?.openStrongbox(thing, by),
  }),
  item('castle trap door', {
    graphic: 0xa1cb,
    name: 'a trap door',
    since: 'ej',
    onUse: (thing, by) => jr(thing)?.trapDoor(thing, by),
  }),
  named('sandalwood box', 0x9aa, 1159355),
  item('ivers rounding whirlpool', {
    graphic: 0x1bc3,
    since: 'ej',
    onStep: (thing, who) => jr(thing)?.whirlpool(who),
  }),
  item('well of souls exit', {
    graphic: 0x1bc3,
    since: 'ej',
    onStep: (thing, who) => jr(thing)?.leaveWell(who),
  }),
  item('well of souls ankh', {
    graphic: 0x1e5d,
    alsoGraphics: [0x1e5c],
    since: 'ej',
    onUse: (thing, by) => jr(thing)?.ankh(by),
  }),
];
