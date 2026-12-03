import { item, type Being, type Thing } from '@uojs/server/scripting';
import { instrumentLook } from '../items/_instrument-look.ts';

/**
 * The bard's instruments (game/skills/barding.ts): each played by using it,
 * well or badly by Musicianship, and the one their bard's skills are played
 * on. Every item of these graphics is one.
 */
const play = (thing: Thing, by: Being): void =>
  by.engine.service<{ play(instrument: Thing, by: Being): void }>('barding')?.play(thing, by);

const instruments = [
  item('lap harp', { graphic: 0x0eb2, everyOne: true, onUse: play, onLook: instrumentLook }),
  item('standing harp', { graphic: 0x0eb1, everyOne: true, onUse: play, onLook: instrumentLook }),
  item('lute', {
    graphic: 0x0eb3,
    alsoGraphics: [0x0eb4],
    everyOne: true,
    onUse: play,
    onLook: instrumentLook,
  }),
  item('drums', { graphic: 0x0e9c, everyOne: true, onUse: play, onLook: instrumentLook }),
  item('tambourine', { graphic: 0x0e9d, everyOne: true, onUse: play, onLook: instrumentLook }),
  item('tambourine with tassels', {
    graphic: 0x0e9e,
    everyOne: true,
    onUse: play,
    onLook: instrumentLook,
  }),
  // Samurai Empire's, which carpenters make and Tokuno's carpenters sell.
  item('bamboo flute', {
    graphic: 0x2805,
    everyOne: true,
    since: 'se',
    onUse: play,
    onLook: instrumentLook,
  }),
  // Stygian Abyss's aud-char, the gargoyles' instrument, which carpenters make and the gargoyles' tinkers sell.
  item('aud char', {
    graphic: 0x403b,
    everyOne: true,
    since: 'sa',
    onUse: play,
    onLook: instrumentLook,
  }),
];

export default instruments;
