import type { Being, Creature } from '@uojs/server/scripting';
import type { Barding } from '../../../skills/barding.ts';
import { LAYER } from '../../../people/_people.ts';

/**
 * What some of the fey do in a fight beyond their blows and spells, from
 * Mondain's Legacy on.
 *
 * - A dryad's beauty (the dryad's and the insane dryad's). While it fights,
 *   one thought in ten and no oftener than every ten seconds, every player
 *   within ten tiles who is not hidden and whom it may harm forgets the
 *   battle (1072065): their fight is ended and their weapon lowered. And one
 *   thought in two hundred, no oftener than once a minute, every man among
 *   them finds his clothing too confining (1072197): what he wears over his
 *   chest, his shirt and his trousers go into his pack.
 * - A satyr's music (the satyr's and the enslaved satyr's): while it fights,
 *   as it thinks, one time in three for each and five to twelve and a half
 *   seconds apart for each, a song of discord at whom it fights if they are
 *   not in discord already, else a calming one if they are not calm, else
 *   one setting them upon another near them; played with its own
 *   Musicianship and bard's skills as a creature plays
 *   (game/skills/barding.ts `perform`).
 *
 * Left out: the twenty to eighty seconds for which one who gazed on a dryad
 * cannot begin a fight again (nothing here holds a player from fighting).
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the fey beside it are made with this.
 */
const charmed = (self: Creature, who: Being): boolean =>
  who.isPlayer &&
  !who.isStaff &&
  !who.dead &&
  !who.hidden &&
  self.engine.forbidden('harm', self, who) === undefined;

const UNDRESSED: readonly number[] = [
  LAYER.outerTorso,
  LAYER.innerTorso,
  LAYER.middleTorso,
  LAYER.pants,
  LAYER.shirt,
];

export function dryadThink(self: Creature): void {
  if (!self.fighting || self.dead || !self.engine.era.atLeast('ml')) return;
  if (Math.random() < 0.1 && self.ready('area peace', 10)) {
    for (const who of self.nearby(10)) {
      if (!charmed(self, who)) continue;
      who.tellCliloc(1072065); // You gaze upon the dryad's beauty, and forget to continue battling!
      who.effect(0x376a, { speed: 1, duration: 20 });
      who.setFighting(undefined);
      who.setWarMode(false);
    }
    self.sound(0x1d3);
  }
  if (Math.random() < 0.005 && self.ready('area undress', 60)) {
    for (const who of self.nearby(10)) {
      if (!charmed(self, who) || who.female || !who.pack) continue;
      for (const { thing, layer } of who.worn())
        if (UNDRESSED.includes(layer) && thing.movable) who.stow(thing);
      who.tellCliloc(1072197); // The dryad's beauty makes your blood race. Your clothing is too confining.
    }
  }
}

const SONGS = ['discordance', 'peacemaking', 'provocation'] as const;

export function satyrThink(self: Creature): void {
  const target = self.fighting;
  if (!target || target.dead || self.dead || !self.engine.era.atLeast('ml')) return;
  const barding = self.engine.service<Barding>('barding');
  if (!barding) return;
  const now = self.engine.now();
  for (const song of SONGS) {
    if (song === 'discordance' && barding.inDiscord(target)) continue;
    if (song === 'peacemaking' && barding.pacified(target)) continue;
    if (now < Number(self.data[`next ${song}`] ?? 0) || Math.random() >= 0.33) continue;
    barding.perform(self, song, target);
    self.data[`next ${song}`] = now + 5 + Math.random() * 7.5;
    return;
  }
}
