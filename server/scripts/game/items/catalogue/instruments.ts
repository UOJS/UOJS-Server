import { item } from '@uojs/server/scripting';

/**
 * The game's plain instruments, by name: made by its name, each is the
 * plain item of its graphic, as if made by the graphic, and is whatever every
 * item of that graphic is. A kind of item described by hand under the same
 * name is that one instead.
 *
 * Written by tools/content-extract (--item-scripts), afresh each time.
 */
export default [
  item('aud char', { graphic: 0x403b, since: 'sa', plain: true }),
  item('bamboo flute', { graphic: 0x2805, since: 'aos', plain: true }),
  item('cello addon', { graphic: 0x1, plain: true }),
  item('cello component', { graphic: 0x4c3e, alsoGraphics: [0x4c3f], since: 'sa', plain: true }),
  item('cello deed', { graphic: 0x14f0, plain: true }),
  item('cow bell addon', { graphic: 0x1, plain: true }),
  item('cow bell component', { graphic: 0x4c5a, alsoGraphics: [0x4c5b], since: 'sa', plain: true }),
  item('cow bell deed', { graphic: 0x14f0, plain: true }),
  item('drums', { graphic: 0xe9c, plain: true }),
  item('fire horn', { graphic: 0xfc7, plain: true }),
  item('harp', { graphic: 0xeb1, plain: true }),
  item('lap harp', { graphic: 0xeb2, plain: true }),
  item('lute', { graphic: 0xeb3, plain: true }),
  item('tambourine', { graphic: 0xe9d, plain: true }),
  item('tambourine tassel', { graphic: 0xe9e, plain: true }),
  item('trumpet addon', { graphic: 0x1, plain: true }),
  item('trumpet component', { graphic: 0x4c3c, alsoGraphics: [0x4c3d], since: 'sa', plain: true }),
  item('trumpet deed', { graphic: 0x14f0, plain: true }),
  item('wall mounted bell east addon', { graphic: 0x1, plain: true }),
  item('wall mounted bell east deed', { graphic: 0x14f0, plain: true }),
  item('wall mounted bell south addon', { graphic: 0x1, plain: true }),
  item('wall mounted bell south deed', { graphic: 0x14f0, plain: true }),
];
