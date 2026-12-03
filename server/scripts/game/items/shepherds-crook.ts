import { item, type Being, type Creature } from '@uojs/server/scripting';

/**
 * A shepherd's crook, for herding, in every era. It fights as
 * the plain weapon of its graphic does.
 *
 * Used, it asks for an animal (502464), then for where to send it (502475).
 * An animal will do if it can be tamed and is no paragon; a creature of a
 * champion's spawn, which cannot be tamed, will do if it is of the kinds
 * in CHAMPION_HERDABLE. One that is someone's is "tame already" (502467). Herding is
 * checked from thirty points below what taming it takes to thirty (and up to
 * nine more) above; a shepherd above even that is told it "wasn't even
 * challenging" (502471). Sent, it walks there (502479); the shepherd may
 * click themselves to have it follow them. How it walks is the creatures
 * system's (`herd`).
 *
 * The crook does not wear as it would on Siege Perilous, which is not a rule
 * set here.
 */

/** The kinds a champion's spawn may still be herded of. */
const CHAMPION_HERDABLE = [
  'strongmongbat',
  'imp',
  'scorpion',
  'giantspider',
  'snake',
  'lavalizard',
  'drake',
  'dragon',
  'kirin',
  'unicorn',
  'giantrat',
  'slime',
  'direwolf',
  'hellhound',
  'deathwatchbeetle',
  'lesserhiryu',
  'hiryu',
];
const RANGE = 10;

function herdable(creature: Being): boolean {
  if (creature.data['paragon'] === true || creature.natural?.taming === undefined) return false;
  return creature.data['untamable'] !== true || CHAMPION_HERDABLE.includes(creature.kind);
}

export default item('shepherds crook', {
  graphic: 0x0e81,
  alsoGraphics: [0x0e82],
  everyOne: true,
  onUse(_crook, by) {
    by.tellCliloc(502464); // Target the animal you wish to herd.
    by.pickThen(
      (picked) => {
        const animal = picked?.being;
        if (!picked) return;
        if (!animal || animal.isPlayer || animal.map !== by.map || by.distanceTo(animal) > RANGE)
          return by.tellCliloc(502472); // You don't seem to be able to persuade that to move.
        if (!herdable(animal)) return by.tellCliloc(502468); // That is not a herdable animal.
        if (animal.masterSerial !== undefined) return by.tellCliloc(502467, animal); // That animal looks tame already.
        by.tellCliloc(502475); // Click where you wish the animal to go.
        by.pickThen((where) => send(by, animal as Creature, where));
      },
      undefined,
      { ground: false },
    );
  },
});

function send(
  by: Being,
  animal: Creature,
  where: { being?: Being; spot?: { x: number; y: number } } | undefined,
): void {
  // Clicking themselves, the shepherd is followed; anyone else clicked is only where they stand.
  const follow = where?.being?.is(by) === true;
  const spot = where?.being ? { x: where.being.x, y: where.being.y } : where?.spot;
  if (!spot || animal.gone || animal.dead) return;
  if (by.distanceTo(spot) > RANGE) return by.tellCliloc(502472); // You don't seem to be able to persuade that to move.
  const taming = animal.natural?.taming ?? 0;
  const min = taming - 30;
  const max = taming + 30 + Math.floor(Math.random() * 10);
  const points = by.skill('Herding');
  if (max <= points) by.tellCliloc(502471, animal); // That wasn't even challenging.
  // The chance as it comes out: below nothing is too hard to try, and teaches nothing.
  if (!by.checkSkill('Herding', (points - min) / (max - min), animal)) return by.tellCliloc(502472); // You don't seem to be able to persuade that to move.
  by.engine
    .service<{ herd(self: Being, to: { x: number; y: number } | Being): void }>('creatures')
    ?.herd(animal, follow ? by : { x: spot.x, y: spot.y });
  by.tellCliloc(502479); // The animal walks where it was instructed to.
}
