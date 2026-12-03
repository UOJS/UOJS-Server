import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Alacrity } from '../../skills/alacrity.ts';
import { STAR_ROOM } from './index.ts';

/**
 * What champion spawns leave (game/features/champion-spawns/index.ts): a scroll of power, which raises how far its reader may go in a
 * skill (110 to 120 from a champion, 105, "wondrous", from a spawn levelled on Felucca); a scroll of
 * transcendence, which raises the skill itself; a champion's skull; and the black moongate to the star room.
 * All but the scroll of power are of Lord Blackthorn's Revenge on, with the spawns (the scroll of
 * transcendence of Mondain's Legacy); the scroll of power is made by bulk orders too, so it is kept in every era.
 */
const powerScroll = item('power scroll', {
  graphic: 0x14f0,
  onUse(scroll, by) {
    if (!scroll.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const skill = String(scroll.data['skill'] ?? '');
    const value = Number(scroll.data['value'] ?? 0);
    if (!skill || !value) return;
    if (by.skillCap(skill) >= value) return by.tellCliloc(1049511, undefined, { args: skill }); // Your ~1_type~ is too high for this power scroll.
    by.setSkillCap(skill, value);
    by.tellCliloc(1049513, undefined, { args: skill }); // You feel a surge of magic as the scroll enhances your ~1_type~!
    by.sound(0x1ea);
    scroll.consume(1);
  },
  tooltip: (scroll) => [
    {
      cliloc: 1042971,
      args: `${String(scroll.data['skill'] ?? '')}: ${Number(scroll.data['value'] ?? 0)}`,
    },
  ],
});

const tenths = (points: number): number => Math.round(points * 10) / 10;

/**
 * A scroll of transcendence, from Mondain's Legacy (Publish 57, December
 * 2008, brought them with the champion spawns' levelling rewards): read from
 * the pack, it raises its reader's skill itself (not its cap) by its points,
 * as far as the skill's cap allows (what is over is lost). Not for a skill
 * held or set to fall, nor one at its cap; at the total cap it takes what is
 * over from skills set to fall, and without enough of them it is refused
 * (1094935). No timer, no binding to an account. From Stygian Abyss on it
 * is refused while a scroll of alacrity quickens its reader (1077951).
 *
 * Its data: `skill`, the skill's name as the server names skills ("Magery",
 * "Animal Taming"), and `value`, its points (0.7, or 3.0). Its name and
 * tooltip come from these, so another script makes one with nothing more:
 *
 *   const scroll = corpse.add('scroll of transcendence');
 *   scroll?.set('skill', 'Magery');
 *   scroll?.set('value', 3);
 */
const scrollOfTranscendence = item('scroll of transcendence', {
  name: 'a scroll of transcendence',
  graphic: 0x14ef,
  hue: 0x490,
  since: 'ml',
  onLook: () => ({ cliloc: 1094934 }), // Scroll of Transcendence
  tooltip: (scroll) => [
    {
      cliloc: 1076759, // ~1_val~ ~2_val~
      args: `${String(scroll.data['skill'] ?? '').toLowerCase()}\t${tenths(Number(scroll.data['value'] ?? 0)).toFixed(1)} Skill Points`,
    },
  ],
  onUse(scroll, by) {
    if (!scroll.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const skill = String(scroll.data['skill'] ?? '');
    const value = tenths(Number(scroll.data['value'] ?? 0));
    if (!by.engine.skillNames().includes(skill) || !(value > 0)) return;
    // Not while a scroll of alacrity quickens its reader (from Stygian Abyss, which gives them; the two never stacked).
    if (by.engine.service<Alacrity>('alacrity')?.active(by)) return by.tellCliloc(1077951); // You are already under the effect of an accelerated skillgain scroll.
    const base = by.baseSkill(skill);
    const gain = tenths(Math.min(value, by.skillCap(skill) - base));
    // You cannot increase this skill at this time. The skill may be locked or set to lower in your
    // skill menu. If you are at your total skill cap, you must use a Powerscroll to increase your current skill cap.
    if (gain <= 0 || by.skillLock(skill) !== 'up') return by.tellCliloc(1094935);
    const all = by.engine.skillNames();
    const total = all.reduce((sum, name) => sum + by.baseSkill(name), 0);
    let over = tenths(total + gain - by.totalSkillCap);
    const taken: [string, number][] = [];
    for (const name of all) {
      if (over <= 0) break;
      if (name === skill || by.skillLock(name) !== 'down') continue;
      const less = tenths(Math.min(over, by.baseSkill(name)));
      if (less <= 0) continue;
      taken.push([name, less]);
      over = tenths(over - less);
    }
    if (over > 0) return by.tellCliloc(1094935);
    for (const [name, less] of taken) by.setSkill(name, tenths(by.baseSkill(name) - less));
    by.setSkill(skill, tenths(base + gain));
    by.tellCliloc(1049513, undefined, { args: skill }); // You feel a surge of magic as the scroll enhances your ~1_type~!
    by.sound(0x1f7);
    by.effect(0x373a, { speed: 35, duration: 45 });
    by.effect(0x376a, { speed: 35, duration: 45 });
    scroll.consume(1);
  },
});

const championSkull = item('champion skull', { graphic: 0x1ae1, since: 'lbr' });

/** The black moongate at a fallen champion's altar: it takes whoever steps in to the star room. */
const championMoongate = item('champion moongate', {
  name: 'a black moongate',
  graphic: 0x1fd4,
  since: 'lbr',
  onStep(gate, who) {
    if (!who.isPlayer || who.dead) return;
    who.engine.teleport(who, STAR_ROOM);
    who.sound(0x1fe);
  },
});

/** One of the Harrower's sixteen: raises its reader's stat cap to its value (230 to 250). */
const statCapScroll = item('stat cap scroll', {
  graphic: 0x14f0,
  since: 'lbr',
  hue: 0x481,
  onUse(scroll, by) {
    if (!scroll.holder?.is(by)) return by.tellCliloc(1042001); // That must be in your pack for you to use it.
    const value = Number(scroll.data['value'] ?? 0);
    if (!value) return;
    if (by.statCap >= value) return by.tellCliloc(1049510); // Your stats are too high for this power scroll.
    by.setStatCap(value);
    by.tellCliloc(1049512); // You feel a surge of magic as the scroll enhances your powers!
    by.sound(0x1ea);
    scroll.consume(1);
  },
});

/** A brazier of the star room's platform, for one champion's skull (game/features/champion-spawns/harrower.ts). */
const brazier = item('champion skull brazier', {
  graphic: 0x19bb,
  since: 'lbr',
  onUse: (thing, by) =>
    by.engine
      .service<{ useBrazier(brazier: Thing, by: Being): void }>('harrower')
      ?.useBrazier(thing, by),
  onLook: (thing) => thing.givenName || 'a brazier',
});

/** The dark moongate on the platform while the Harrower lives, to the entrance of its dungeon. */
const harrowerGate = item('harrower gate', {
  name: 'a dark moongate',
  graphic: 0x1fd4,
  since: 'lbr',
  onStep(gate, who) {
    const to = gate.data['to'] as { map: number; x: number; y: number; z: number } | undefined;
    if (!to || !who.isPlayer || who.dead) return;
    who.engine.teleport(who, to);
    who.sound(0x1fe);
  },
});

export default [
  powerScroll,
  scrollOfTranscendence,
  championSkull,
  championMoongate,
  statCapScroll,
  brazier,
  harrowerGate,
];
