import { system, type Being } from '@uojs/server/scripting';
import { DYING, HURT_LITTLE, HURT_MUCH, TONGUES, type Tongue } from './_tongues.ts';

/**
 * Creatures that speak a tongue of their own: orcs, ratmen, lizardmen and wisps, and the kinds made
 * from them (the table of kinds is in `_tongues.ts`). Each line in the tongue is a sentence of
 * made-up words of its syllables, in its colour, with its sound.
 *
 * - **A player comes near.** As a player (not a hidden member of staff) steps within five tiles of
 *   one, from farther off, it says a sentence of six words one time in ten. Wisps do only this.
 * - **It is hurt.** One time in ten, as it is hurt and lives, it says two or three words of its
 *   tongue and then, in plain words, "Ouch!" and the like for less than five, "Me hurt!" and the like
 *   for more.
 * - **It dies.** One time in ten, two or three words and a last cry: "Revenge!", "Me no die!"...
 * - **It is spoken to.** When a living player within three tiles, facing it, says one of the words it
 *   listens for ("kill", "gold", "dragon", "stupid"...) as a word by itself, and it faces the player,
 *   it answers every time: a few words of its tongue (more for a longer speech, two to six), then a
 *   word or two of the player's or its own: "Me kill?", "Gold thee!", "Meat! Crunch.". The game
 *   ships its creatures with this switched off; a setting here turns it off again.
 */
export default system(
  'tongues',
  ({ engine, settings, onSpeech, onHurt, onDeath, onPlaced, onLogout }) => {
    const mine = settings({
      answers: {
        label: 'Creatures answer what is said to them',
        help: 'Orcs, ratmen and lizardmen spoken to from close by, face to face, answer some words in their own tongue.',
        type: 'boolean',
        default: true,
      },
    });

    const tongueOf = (being: Being): Tongue | undefined =>
      being.isPlayer ? undefined : TONGUES[being.kind];

    function say(creature: Being, tongue: Tongue, words: number): void {
      creature.say(sentence(tongue, words), tongue.hue);
      creature.sound(tongue.sound);
    }

    /** A few words of the tongue, and then a line in plain words. */
    function sayTranslated(creature: Being, tongue: Tongue, lines: readonly string[]): void {
      say(creature, tongue, between(2, 3));
      creature.say(pick(lines), tongue.hue);
    }

    // Spoken to.
    onSpeech((speaker, text) => {
      if (!mine.answers || !speaker.isPlayer || speaker.dead) return;
      for (const creature of engine.beingsNear(speaker, 3)) {
        const tongue = tongueOf(creature);
        if (!tongue?.keywords || !tongue.responses) continue;
        if (creature.dead || speaker.distanceTo(creature) > 3) continue;
        if (speaker.facing !== directionTo(speaker, creature)) continue;
        if (creature.facing !== directionTo(creature, speaker)) continue;
        const answer = answerTo(tongue, text);
        if (!answer) continue;
        say(creature, tongue, answer.words);
        creature.say(answer.line, tongue.hue);
      }
    });

    // Where each player in the game last stood, to tell when one comes within five tiles of a creature from farther off.
    const lastSpot = new Map<number, { map: number; x: number; y: number }>();
    onLogout(({ serial }) => void lastSpot.delete(serial));
    onPlaced((player) => {
      const before = lastSpot.get(player.serial);
      lastSpot.set(player.serial, { map: player.map, x: player.x, y: player.y });
      if (!before || before.map !== player.map) return;
      if (player.hidden && player.isStaff) return;
      for (const creature of engine.beingsNear(player, 5)) {
        const tongue = tongueOf(creature);
        if (!tongue) continue;
        if (Math.max(Math.abs(creature.x - before.x), Math.abs(creature.y - before.y)) <= 5)
          continue;
        if (Math.random() < 0.1) say(creature, tongue, 6);
      }
    });

    onHurt((who, _by, amount) => {
      const tongue = tongueOf(who);
      if (!tongue?.speaksInFight || Math.random() >= 0.1) return;
      sayTranslated(who, tongue, amount < 5 ? HURT_LITTLE : HURT_MUCH);
    });

    onDeath((victim) => {
      const tongue = tongueOf(victim);
      if (!tongue?.speaksInFight || Math.random() >= 0.1) return;
      sayTranslated(victim, tongue, DYING);
    });
  },
  'Orcs, ratmen, lizardmen and wisps speak in their own tongues: as a player comes near, as they are hurt and die, and in answer to what is said to them.',
);

/** A whole number from the least to the most, each as likely. */
function between(least: number, most: number): number {
  return least + Math.floor(Math.random() * (most - least + 1));
}

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)]!;
}

function capital(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

/** A word of one to three syllables, or one time in three and a bit, of one to five. */
function word(tongue: Tongue): string {
  const syllables = Math.random() < 0.3 ? between(1, 5) : between(1, 3);
  let made = '';
  for (let i = 0; i < syllables; i++) made += pick(tongue.syllables);
  return made;
}

/**
 * A sentence of so many words: mostly a space between them, now and then a full stop or a cry, after
 * which the next word begins with a capital, as the first does; and a full stop or a cry at the end.
 */
export function sentence(tongue: Tongue, words: number): string {
  let made = '';
  let upper = true;
  for (let i = 0; i < words; i++) {
    if (i > 0) {
      const roll = between(1, 15);
      if (roll < 11) made += ' ';
      else {
        upper = true;
        made += roll > 13 ? '! ' : '. ';
      }
    }
    const next = word(tongue);
    made += upper ? capital(next) : next;
    upper = false;
  }
  return made + (between(1, 5) === 1 ? '!' : '.');
}

/**
 * How a creature answers what was said, if it heard a word it listens for: the number of words of its
 * tongue to say first, and the line in plain words after. A word counts only as a word by itself
 * between spaces, in any case.
 */
export function answerTo(
  tongue: Tongue,
  text: string,
): { words: number; line: string } | undefined {
  if (!tongue.keywords || !tongue.responses) return undefined;
  const listened = new Set(tongue.keywords);
  const split = text.split(' ');
  const found = split.map((one) => one.toLowerCase()).filter((one) => listened.has(one));
  if (found.length === 0) return undefined;
  const responses = tongue.responses;
  const any = (): string => {
    const roll = Math.floor(Math.random() * (found.length + responses.length));
    return roll < found.length ? found[roll]! : responses[roll - found.length]!;
  };
  const first = Math.random() < 0.5 ? any() : pick(found);
  const second = any();
  const lines = [
    `Me ${first}?`,
    `${capital(first)} thee!`,
    `${capital(first)}?`,
    `${capital(first)}! ${capital(second)}.`,
    `${capital(first)}.`,
    `${capital(first)}? ${capital(second)}.`,
  ];
  const most = Math.min(6, Math.max(2, Math.floor(split.length / 2) + 1));
  return { words: between(2, most), line: pick(lines) };
}

/** The way one faces to look at another, as the game reckons it on its slanted grid: 0 is north, round by the east to 7. */
export function directionTo(from: Being, to: Being): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const rx = (dx - dy) * 44;
  const ry = (dx + dy) * 44;
  const ax = Math.abs(rx);
  const ay = Math.abs(ry);
  if ((ay >> 1) - ax >= 0) return ry > 0 ? 3 : 7;
  if ((ax >> 1) - ay >= 0) return rx > 0 ? 1 : 5;
  if (rx >= 0 && ry >= 0) return 2;
  if (rx >= 0 && ry < 0) return 0;
  if (rx < 0 && ry < 0) return 6;
  return 4;
}
