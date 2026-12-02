import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary, GAME } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { ORC, TONGUES, WISP } from '../scripts/game/creatures/_tongues.ts';
import { answerTo, sentence } from '../scripts/game/creatures/tongues.ts';

/** A player at (30, 30) facing north, and one of a kind just north of them, facing them. */
async function faceToFace(kind: string) {
  const s = await loaded();
  const player = s.person(0x1001, 'Talker', 30, 30);
  player.direction = 0;
  const creature = s.npcs.spawn(kind, { map: 0, x: 30, y: 29, z: 0 }, 0);
  assert.ok(creature, `no ${kind} was made`);
  creature.direction = 4;
  return { s, player, creature };
}

type Kind = { made: string; key: string };
/** The game's animals and monsters, read once. */
let beasts: Kind[] = [];

/** A scene with the creatures that speak, and the ettin, which does not. */
async function loaded() {
  const s = scene();
  for (const one of beasts)
    if (one.key in TONGUES || one.key === 'ettin') s.scripts.builtin(one as never);
  await s.scripts.load(null);
  return s;
}

/** What someone has heard said aloud by others (0xAE speech, its words in UTF-16 from the 48th byte). */
const heard = (s: ReturnType<typeof scene>, who: Mobile): string[] =>
  s.packets(who, 0xae).map((p) =>
    Buffer.from(p.subarray(48, p.length - 2))
      .swap16()
      .toString('utf16le'),
  );

/** What someone has heard since a count of lines. */
const since = (s: ReturnType<typeof scene>, mobile: Mobile, count: number): string[] =>
  heard(s, mobile).slice(count);

describe("creatures' own tongues", () => {
  before(async () => {
    beasts = (await bestiary()) as unknown as Kind[];
  });

  test('every kind in the table is a creature the game has', () => {
    const known = new Set(
      [...beasts, ...(GAME as unknown as Kind[])]
        .filter((one) => one.made === 'creature')
        .map((one) => one.key),
    );
    for (const kind of Object.keys(TONGUES)) assert.ok(known.has(kind), `${kind} is no creature`);
  });

  test('an orc spoken to face to face answers in its tongue and then in plain words', async () => {
    const { s, player } = await faceToFace('orc');
    const before = heard(s, player).length;
    withLuck(0, () => s.say(player, 'I will kill thee'));
    const said = since(s, player, before);
    // Its own words first, then the answer: with the dice at their lowest, "Me" and the word it heard.
    assert.deepEqual(said.length, 2, `heard ${JSON.stringify(said)}`);
    assert.match(said[0]!, /^[A-Z][a-z]+ [a-z]+[.!]$/);
    assert.equal(said[1], 'Me kill?');
    // Both in the orcs' colour, and with their sound.
    const hues = s
      .packets(player, 0xae)
      .slice(-2)
      .map((p) => p.readUInt16BE(10));
    assert.deepEqual(hues, [ORC.hue, ORC.hue]);
    assert.ok(s.packets(player, 0x54).some((p) => p.readUInt16BE(2) === ORC.sound));
  });

  test('it answers only words it listens for, said as words by themselves', async () => {
    const { s, player } = await faceToFace('ratman');
    const before = heard(s, player).length;
    withLuck(0, () => s.say(player, 'hail and well met'));
    withLuck(0, () => s.say(player, 'killing!'));
    assert.deepEqual(since(s, player, before), []);
    withLuck(0, () => s.say(player, 'GOLD'));
    assert.equal(since(s, player, before).at(-1), 'Me gold?');
  });

  test('a creature with no tongue says nothing', async () => {
    const { s, player } = await faceToFace('ettin');
    const before = heard(s, player).length;
    withLuck(0, () => s.say(player, 'kill gold meat'));
    assert.deepEqual(since(s, player, before), []);
  });

  test('a wisp never answers, though it is spoken to face to face', async () => {
    const { s, player } = await faceToFace('wisp');
    const before = heard(s, player).length;
    withLuck(0, () => s.say(player, 'kill gold meat'));
    assert.deepEqual(since(s, player, before), []);
  });

  test('no answer unless the two face each other, within three tiles, and the speaker lives', async () => {
    const { s, player, creature } = await faceToFace('lizardman');
    const before = heard(s, player).length;
    player.direction = 2; // looking east
    withLuck(0, () => s.say(player, 'kill'));
    player.direction = 0;
    creature.direction = 0; // looking away
    withLuck(0, () => s.say(player, 'kill'));
    creature.direction = 4;
    s.world.relocate(creature, { x: 30, y: 26, z: 0 }); // four tiles off
    withLuck(0, () => s.say(player, 'kill'));
    assert.deepEqual(since(s, player, before), []);
    s.world.relocate(creature, { x: 30, y: 27, z: 0 }); // three
    withLuck(0, () => s.say(player, 'kill'));
    assert.equal(since(s, player, before).at(-1), 'Me kill?');
    const count = heard(s, player).length;
    player.dead = true;
    withLuck(0, () => s.say(player, 'kill'));
    assert.equal(heard(s, player).length, count);
  });

  test('answering can be switched off', async () => {
    const { s, player } = await faceToFace('orc');
    s.scripts.setSetting('system:tongues', 'answers', false);
    const before = heard(s, player).length;
    withLuck(0, () => s.say(player, 'kill'));
    assert.deepEqual(since(s, player, before), []);
  });

  test('one time in ten, as a player comes within five tiles from farther off', async () => {
    const s = await loaded();
    const orc = s.npcs.spawn('orc', { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(orc);
    const player = s.person(0x1001, 'Walker', 30, 40);
    const before = heard(s, player).length;
    // Nine times in ten it keeps quiet.
    withLuck(0.5, () => s.world.relocate(player, { x: 30, y: 35, z: 0 }));
    assert.deepEqual(since(s, player, before), []);
    s.world.relocate(player, { x: 30, y: 40, z: 0 });
    // The tenth it says six words of its tongue.
    withLuck(0, () => s.world.relocate(player, { x: 30, y: 35, z: 0 }));
    const said = since(s, player, before);
    assert.equal(said.length, 1);
    assert.equal(said[0]!.split(/[ .!]+/).filter(Boolean).length, 6);
    // Coming nearer still, already within five, says nothing more.
    withLuck(0, () => s.world.relocate(player, { x: 30, y: 34, z: 0 }));
    assert.equal(since(s, player, before).length, 1);
  });

  test('one time in ten it cries out as it is hurt, and as it dies', async () => {
    const { s, player, creature } = await faceToFace('orc');
    const orc = s.scripts.being(creature);
    let before = heard(s, player).length;
    withLuck(0.5, () => orc.damage(3));
    assert.deepEqual(since(s, player, before), []);
    withLuck(0, () => orc.damage(3));
    assert.equal(since(s, player, before).at(-1), 'Ouch!');
    before = heard(s, player).length;
    withLuck(0, () => orc.damage(10));
    assert.equal(since(s, player, before).at(-1), 'Ouch! Me hurt!');
    before = heard(s, player).length;
    withLuck(0, () => orc.slay());
    assert.ok(since(s, player, before).includes('Revenge!'));
  });

  test('a wisp does not cry out when hurt', async () => {
    const { s, player, creature } = await faceToFace('wisp');
    const before = heard(s, player).length;
    withLuck(0, () => s.scripts.being(creature).damage(3));
    assert.deepEqual(since(s, player, before), []);
  });

  test('sentences and answers are made by the rules', async () => {
    // Every word capitalised after a stop, and the sentence ended.
    for (let i = 0; i < 200; i++) {
      const said = sentence(ORC, 6);
      assert.match(said, /^[A-Z]/);
      assert.match(said, /[.!]$/);
      for (const after of said.matchAll(/[.!] (.)/g)) assert.match(after[1]!, /[A-Z]/);
    }
    assert.equal(answerTo(WISP, 'kill'), undefined);
    assert.equal(answerTo(ORC, 'hello there'), undefined);
    // Two to six words of the tongue first, more for a longer speech.
    for (let i = 0; i < 200; i++) {
      const short = answerTo(ORC, 'kill')!;
      assert.equal(short.words, 2);
      const long = answerTo(ORC, 'kill a b c d e f g h i j k l')!;
      assert.ok(long.words >= 2 && long.words <= 6);
    }
  });
});
