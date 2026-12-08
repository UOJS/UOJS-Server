import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { sparedByArea } from './_indirect.ts';

/**
 * Walls and fields: a row of conjured things across the ground that bar the
 * way or hurt whoever stands in them.
 *
 * A row is five wide (a wall, three) and lies across the line from the
 * caster to the spot, so it always bars the way between them. It appears
 * from the middle outwards. The pre-AOS rules hold: a field does not spare
 * its maker, and fields cannot be laid in a guarded town (which the spells
 * say of themselves). In any era it passes over those its maker may not harm
 * and its maker's own: their pets, their party, their guild and its allies.
 *
 * The spells that lay them are in game/spells; each calls `layField` here.
 * What the server keeps is only what a conjured piece is: a thing on the
 * ground that is never saved, is gone when its time is up, and may bar the way.
 */
export type FieldKind = 'wall' | 'fire' | 'poison' | 'paralyze' | 'energy';

interface FieldLook {
  /** Graphics for a row running east-west and one running north-south. */
  eastWest: number;
  northSouth: number;
  halfWidth: number;
  /** Whether nothing can pass through it. */
  blocks: boolean;
  sound: number;
  /** How long it lasts, in seconds, for a caster of this Magery: before Age of Shadows, and from it on where that differs. */
  seconds(magery: number): number;
  aosSeconds?(magery: number): number;
  /** How often it acts on whoever stands in it, in seconds, after a first half second; 0 for never. */
  every: number;
}

const FIELDS: Readonly<Record<FieldKind, FieldLook>> = {
  wall: {
    eastWest: 0x80,
    northSouth: 0x80,
    halfWidth: 1,
    blocks: true,
    sound: 0x1f6,
    seconds: () => 10,
    every: 0,
  },
  fire: {
    eastWest: 0x398c,
    northSouth: 0x3996,
    halfWidth: 2,
    blocks: false,
    sound: 0x20c,
    seconds: (m) => 4 + m * 0.5,
    aosSeconds: (m) => Math.trunc((15 + Math.trunc(Math.trunc(m * 10) / 5)) / 4),
    every: 1,
  },
  poison: {
    eastWest: 0x3915,
    northSouth: 0x3922,
    halfWidth: 2,
    blocks: false,
    sound: 0x20b,
    seconds: (m) => 3 + Math.floor((m * 10) / 25),
    every: 1.5,
  },
  paralyze: {
    eastWest: 0x3967,
    northSouth: 0x3979,
    halfWidth: 2,
    blocks: false,
    sound: 0x20b,
    seconds: (m) => 3 + m / 3,
    every: 0,
  },
  energy: {
    eastWest: 0x3946,
    northSouth: 0x3956,
    halfWidth: 2,
    blocks: true,
    sound: 0x20b,
    seconds: (m) => m * 0.28 + 2,
    aosSeconds: (m) => Math.trunc((15 + Math.trunc(Math.trunc(m * 10) / 5)) / 7),
    every: 0,
  },
};

/**
 * Lays a row of a field across the line from the caster to a spot. It goes by the server's own "fields" system,
 * not by anything kept in this file: the scripts are read with a number of the reading, so the spell that imports
 * this file and the system read from it are not the same copy of it.
 */
export function layField(caster: Being, at: Spot, kind: FieldKind): void {
  caster.engine
    .service<{ lay(caster: Being, at: Spot, kind: FieldKind): void }>('fields')
    ?.lay(caster, at, kind);
}

export default system(
  'fields',
  ({ engine, shard, onArrive, after, use, provide }) => {
    /** From Age of Shadows on, a poison field is as strong as its maker's Magery and Poisoning, halved together: deadly for a master of both. */
    function poisonLevel(maker: Being | undefined): number {
      if (!maker) return 1;
      const total = Math.trunc(
        (Math.floor(maker.skill('Magery') * 10) + Math.floor(maker.skill('Poisoning') * 10)) / 2,
      );
      return total >= 1000 ? 3 : total > 850 ? 2 : total > 650 ? 1 : 0;
    }

    /** From Age of Shadows on, a paralysis field holds for two seconds and a tenth of what its maker's Evaluating Intelligence wins over the victim's Resisting Spells; three times as long for a creature. */
    function heldFor(maker: Being | undefined, who: Being): number {
      const evaluation = Math.trunc((maker?.skill('Evaluating Intelligence') ?? 0) / 10);
      return Math.max(
        0,
        (2 + evaluation - Math.trunc(who.skill('Resisting Spells') / 10)) * (who.isPlayer ? 1 : 3),
      );
    }

    /** What a piece of a field does to someone standing in it. */
    function touch(piece: Thing, who: Being): void {
      const made = engine.fieldOf(piece);
      if (!made || who.dead || who.invulnerable) return;
      const maker = shard.being(made.by);
      const other = maker && !maker.is(who) ? maker : undefined;
      // From Age of Shadows on a field spares whoever laid it, and its harm is of a kind.
      const later = engine.era.atLeast('aos');
      if (later && maker?.is(who) && made.kind !== 'wall' && made.kind !== 'energy') return;
      // It does nothing to those its maker may not harm (under Trammel's rules), nor to its maker's own (_indirect.ts).
      if (other && (engine.forbidden('harm', other, who) !== undefined || sparedByArea(other, who)))
        return;
      // Whoever laid it is given away by what it does to others, though not by a wall.
      if (other && made.kind !== 'wall' && made.kind !== 'energy') other.reveal();
      const here = { map: who.map, x: who.x, y: who.y, z: who.z };

      if (made.kind === 'fire') {
        if (later) {
          // Two points of fire, which fire resistance reduces as it does any.
          engine.soundAt(here, 0x208);
          use<{ harm(target: Being, amount: number, kinds: { fire: number }, from?: Being): void }>(
            'combat',
          )?.harm(who, 2, { fire: 100 }, other);
          return;
        }
        // Two points, or one for those with some skill at resisting.
        const resisted = who.checkSkill('Resisting Spells', who.skill('Resisting Spells') / 30);
        if (resisted) who.tell('You feel yourself resisting magical energy.');
        engine.soundAt(here, 0x208);
        who.damage(resisted ? 1 : 2, other);
      } else if (made.kind === 'poison') {
        // From Age of Shadows on as strong as Magery and Poisoning together allow: regular before it.
        if (who.poison(later ? poisonLevel(maker) : 1, other)) engine.soundAt(here, 0x474);
        if (other) engine.harmed(other, who);
      } else if (made.kind === 'paralyze') {
        if (who.paralyzed) return;
        if (other) engine.harmed(other, who);
        engine.soundAt(here, 0x204);
        who.paralyze(later ? heldFor(maker, who) : 7 + made.magery * 0.2);
      }
    }

    function place(
      caster: Being,
      kind: FieldKind,
      graphic: number,
      at: Spot,
      seconds: number,
      magery: number,
    ): void {
      const look = FIELDS[kind];
      const piece = engine.conjure(
        graphic,
        at,
        { kind, by: caster, magery, blocks: look.blocks },
        seconds,
      );
      if (!piece) return;
      // Whoever is standing there when it appears is in it.
      for (const who of shard.at(at)) touch(piece, who);
      if (look.every === 0) return;
      const tick = (): void => {
        if (!piece.exists) return;
        for (const who of shard.at(at)) touch(piece, who);
        after(look.every, tick);
      };
      after(0.5, tick);
    }

    function layRow(caster: Being, at: Spot, kind: FieldKind): void {
      const look = FIELDS[kind];
      const magery = caster.skill('Magery');
      // Which way the row runs: across whichever way the caster is facing the spot.
      const dx = caster.x - at.x;
      const dy = caster.y - at.y;
      const rx = (dx - dy) * 44;
      const ry = (dx + dy) * 44;
      const eastWest = rx >= 0 && ry >= 0 ? false : rx >= 0 || ry >= 0;
      const lasts =
        engine.era.atLeast('aos') && look.aosSeconds
          ? look.aosSeconds(magery)
          : look.seconds(magery);

      engine.soundAt({ map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z }, look.sound);
      for (let offset = -look.halfWidth; offset <= look.halfWidth; offset++) {
        const spot = {
          map: caster.map,
          x: at.x + (eastWest ? offset : 0),
          y: at.y + (eastWest ? 0 : offset),
        };
        // A wall stands all at once; a field spreads from the middle.
        const delay = kind === 'wall' ? 0 : Math.abs(offset) * 0.3;
        const lay = (): void =>
          place(
            caster,
            kind,
            eastWest ? look.eastWest : look.northSouth,
            spot,
            lasts - delay,
            magery,
          );
        if (delay === 0) lay();
        else after(delay, lay);
      }
    }
    provide('fields', { lay: layRow });

    // Someone has stepped somewhere: a field lying there burns, poisons or holds them.
    onArrive((who) => {
      for (const thing of shard.thingsAt({ map: who.map, x: who.x, y: who.y }))
        if (engine.fieldOf(thing)) touch(thing, who);
    });
  },
  'Fields and walls conjured by magic, and what they do to whoever stands in them.',
);
