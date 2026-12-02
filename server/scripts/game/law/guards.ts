import { system, type Being } from '@uojs/server/scripting';

/**
 * The guards of a guarded town.
 *
 * Who is a criminal or a murderer is the law's to keep (the server's
 * justice); what the guards do about it is here. They act against criminals
 * and murderers among players, and against creatures that go for people and
 * are nobody's (a pet, or something summoned, is its master's to answer for:
 * what it does makes its master a criminal, and the guards come for them). If
 * a townsperson sees the offence, they cry out and a guard comes at once;
 * otherwise anyone has a short while to call "Guards!" on a criminal. A
 * murderer, and a monster, may be called on for as long as they stand in town.
 *
 * What a guard does when it arrives is the guard's own script
 * (game/people/townsfolk/guard.ts): this decides that one comes, and for whom.
 */
/** The client's numbers for a call for the guards, and for taking stock of one's murders. */
const KEYWORD_GUARDS = 0x07;
const KEYWORD_SINS = 0x32;
/**
 * What a townsperson who sees a crime cries, in the client's own words: one of "Thou'rt scum! Guards!", "Guards! A
 * villain!", "Tis a villain! Guards!", "Guards! help!", "Help! Guards! Flood, fire, famine!", "Aaaah! They will kill
 * me! Guards!", "Arrest this scum!", "Guards! Guards!", "Guards! Help!" and "I hope the guards catch thee, scum!".
 */
const OUTCRIES = [
  1013037, 1013038, 1013039, 1013040, 1013041, 1013042, 1013043, 1013052, 501603, 1007037,
];

export default system(
  'guards',
  ({ engine, shard, settings, onCrime, onHarm, onSpeech, onLogout, every }) => {
    const mine = settings({
      windowSeconds: {
        label: 'How long the guards may be called on a criminal',
        help: 'After a crime nobody saw. A murderer, and a monster, may be called on for as long as they stand in town.',
        type: 'number',
        default: 15,
        min: 1,
        max: 600,
        unit: 'seconds',
      },
      witnessRange: {
        label: 'How far a townsperson sees a crime',
        help: 'A townsperson this near cries out, and a guard comes at once.',
        type: 'number',
        default: 8,
        min: 0,
        max: 18,
        unit: 'tiles',
      },
      callRange: {
        label: 'How far a call for the guards carries',
        type: 'number',
        default: 14,
        min: 1,
        max: 18,
        unit: 'tiles',
      },
    });

    /** Who the guards may be called on, by serial, and how many seconds they have left. */
    const wanted = new Map<number, number>();

    /** Whether someone stands where guards keep the peace: a guarded town, or from High Seas the guarded ground about a duelling arena (game/features/arenas/index.ts). */
    const guarded = (who: Being): boolean =>
      // A city where Vice vs Virtue's battle is fought has no guards while it lasts (game/features/vice-vs-virtue/index.ts, from High Seas).
      (who.town?.guarded === true &&
        engine.service<{ unguarded(who: Being): boolean }>('vvv')?.unguarded(who) !== true) ||
      engine.service<{ guards(who: Being): boolean }>('arenas')?.guards(who) === true;

    /** Whether the guards of the town someone stands in would act against them. */
    const isCandidate = (who: Being): boolean => {
      if (who.dead || who.isStaff || !guarded(who)) return false;
      // A creature that goes for people, and is nobody's: a pet or something summoned is its master's to answer for.
      // High Seas' pirates and merchants are none of the guards' (Publish 68.3: "Guards can no longer be called on Pirates").
      if (!who.isPlayer)
        return (
          !who.invulnerable &&
          who.hostile &&
          who.masterSerial === undefined &&
          who.data['npcShip'] === undefined &&
          who.data['captive'] !== true
        );
      return who.criminal || who.murderer;
    };

    /** A guard is sent for the offender. */
    function summon(offender: Being): void {
      if (offender.dead) return;
      if (wanted.delete(offender.serial)) offender.tellCliloc(502276); // Guards can no longer be called on you.
      // Called for the moment: never saved, gone at a restart as after its while (people/townsfolk/guard.ts).
      const guard = engine.spawnAt('guard', offender, 2, { passing: true });
      if (!guard) return;
      engine.announce('guards.called', {
        on: engine.describe(offender),
        region: offender.town?.name ?? '',
      });
      guard.order('arrest', offender);
    }

    /**
     * Someone has done something the guards care about. With townsfolk near, one
     * of them cries out and a guard comes at once; otherwise anyone has a short
     * while to call the guards on them.
     */
    function mayCome(who: Being): void {
      if (!isCandidate(who)) return;
      const witness = who
        .nearby(mine.witnessRange)
        .find(
          (one) => !one.isPlayer && one.invulnerable && one.body >= 400 && one.kind !== 'guard',
        );
      if (witness) {
        witness.sayCliloc(OUTCRIES[Math.floor(Math.random() * OUTCRIES.length)] ?? 1013052);
        return summon(who);
      }
      if (!wanted.has(who.serial)) who.tellCliloc(502275); // Guards can now be called on you!
      wanted.set(who.serial, mine.windowSeconds);
    }

    onCrime(mayCome);

    // A monster setting on someone in a guarded town is dealt with at once.
    onHarm((attacker, target) => {
      if (
        !attacker.isPlayer &&
        attacker.hostile &&
        attacker.masterSerial === undefined &&
        attacker.data['npcShip'] === undefined &&
        target.isPlayer &&
        guarded(target)
      )
        summon(attacker);
    });

    onSpeech((speaker, text, keywords) => {
      if (!speaker.isPlayer) return;
      const said = text.toLowerCase();
      // A murderer taking stock.
      if (keywords.includes(KEYWORD_SINS) || said.includes('i must consider my sins')) {
        // From Samurai Empire on in one line.
        if (engine.era.atLeast('se'))
          speaker.tell(
            `Short Term Murders: ${speaker.murders.short} Long Term Murders: ${speaker.murders.long}`,
          );
        else {
          speaker.tell(`Short Term Murders : ${speaker.murders.short}`);
          speaker.tell(`Long Term Murders : ${speaker.murders.long}`);
        }
      }
      // "Guards!": the first of those nearby that the guards may act against is dealt with.
      if (
        speaker.dead ||
        !(keywords.includes(KEYWORD_GUARDS) || /\bguards\b/.test(said)) ||
        !guarded(speaker)
      )
        return;
      const offender = [speaker, ...speaker.nearby(mine.callRange)].find(isCandidate);
      // A criminal whose moment has passed has got away with it; a murderer or a monster never has.
      if (offender && (!offender.isPlayer || offender.murderer || wanted.has(offender.serial)))
        summon(offender);
    });

    onLogout((who) => void wanted.delete(who.serial));

    // Once a second: the moment to call the guards passes, and a murderer is wanted for as long as they stand in town.
    every(1, () => {
      for (const [serial, left] of wanted) {
        const who = shard.being(serial);
        if (who && left > 1 && isCandidate(who)) {
          wanted.set(serial, left - 1);
          continue;
        }
        wanted.delete(serial);
        who?.tellCliloc(502276); // Guards can no longer be called on you.
      }
      for (const who of shard.players())
        if (who.murderer && !who.dead && !wanted.has(who.serial)) mayCome(who);
    });
  },
  'The guards of a guarded town: when one comes, and for whom.',
);
