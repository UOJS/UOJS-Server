import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { propertyOf } from '../../items/_properties.ts';
import { SHRINES, VIRTUE_ARTIFACTS, VIRTUE_DUNGEONS, VIRTUE_GIVEN, shrineBonus } from './_data.ts';

/**
 * The virtue artifacts, from Mondain's Legacy on (the tenth anniversary's,
 * on as the game had it): fifteen things (_data.ts) the
 * creatures of Covetous, Deceit, Despise, Destard, Hythloth, Shame and Wrong
 * give those who slay them, among them the seven armour pieces of the Virtue
 * Armor Set (whose eighth, the Cloak of Humility, is its quest's).
 *
 * - A creature of some fame, never tamed nor summoned, not of a champion's
 *   spawn, slain in one of the seven by a player who is alive, within
 *   eighteen tiles and there too (neither in a house nor on a boat), earns
 *   that player points: its fame, and a hundredth more for each point of the
 *   square root of their luck. Their chance is then 0.000863316841 x
 *   10^(0.00000425531915 x points); won, one of the fifteen at random, with a
 *   sound and a word of it (1062317), in their pack, else their bank box
 *   (1079730), else at their feet (1072523), and their points go back to
 *   nothing. Only the slayer counts, not a pet's master.
 * - The Ankh Pendant, worn, with the word of a virtue spoken on its shrine
 *   (two tiles square, on Felucca or Trammel, in no town or dungeon), gives
 *   an hour of regeneration by the virtue (1079546): Honesty two of mana,
 *   Compassion two of hit points, Valor two of stamina, Justice, Sacrifice
 *   and Honor one or two of two of them, Spirituality one or two (a quarter
 *   of the time) of each, Humility three of one. Then it is a day before the
 *   shrines will give again (1079553, then 1079550 or 1079547 when asked
 *   early; 1079544 while it holds).
 * - The 10th Anniversary Sculpture, touched, gives an hour's luck (1079551):
 *   200 and 50 more for each year of the account's veteran rewards, at most
 *   1,000; a day before any sculpture gives again (1079534 while lucky,
 *   1079550 or 1079548 after, 1079547 at the last); 1079552 when it runs out.
 *
 * What is done otherwise than the game's own script: the time before the
 * shrines give again is told as what is left (it was told as what had passed,
 * which was always nothing).
 *
 * Setting: whether the dungeons give them (on). Kept with each player:
 * their points, a pendant's hour and a sculpture's. Told: `virtue.artifact`.
 * Offered as "virtue-artifacts": `give(to, key?)`, `pointsOf(who)`,
 * `setPoints(who, points)`, `touchSculpture(by)`, `describe(saved)`, `status()`.
 */

export interface VirtueArtifacts {
  give(to: Being, key?: string): Thing | undefined;
  pointsOf(who: Being): number;
  setPoints(who: Being, points: number): void;
  touchSculpture(by: Being): void;
  /** What a player has of it, from what is saved with them: points, a pendant's hour, a sculpture's. */
  describe(saved: Readonly<Record<string, unknown>>): Record<string, unknown>;
  status(): Record<string, unknown>;
}

const A = 0.000863316841,
  B = 0.00000425531915;
const HOUR = 3_600_000,
  DAY = 24 * HOUR;
const NECK = 10;
const PENDANT = 'laid ankh pendant',
  SCULPTURE = 'laid tenth anniversary sculpture';
const random = (n: number): number => Math.floor(Math.random() * n);

interface Meditation {
  virtue: string;
  until: number;
  regenHits: number;
  regenStam: number;
  regenMana: number;
}

export default system(
  'virtue-artifacts',
  ({ engine, shard, settings, use, onDeath, onSpeech, onLogin, every, provide }) => {
    const mine = settings({
      drops: {
        label: 'The seven dungeons give virtue artifacts',
        help: "The tenth anniversary's virtue artifacts, earned by fame on the creatures of Covetous, Deceit, Despise, Destard, Hythloth, Shame and Wrong; on as the game had it.",
        type: 'boolean',
        default: true,
      },
    });
    const given = new Map<string, number>();

    const pointsOf = (who: Being): number => Number(who.saved['virtuePoints'] ?? 0);
    const setPoints = (who: Being, points: number): void =>
      who.save('virtuePoints', Math.max(0, Math.trunc(points)));

    /** Where they count: one of the seven, in neither a house nor a boat. */
    function counts(who: Being): boolean {
      const spot: Spot = { map: who.map, x: who.x, y: who.y, z: who.z };
      if (engine.houseAt(spot)) return false;
      if (use<{ shipOf(who: Being): number | undefined }>('boats')?.shipOf(who) !== undefined)
        return false;
      return VIRTUE_DUNGEONS.some((name) => engine.inPlace(name, spot));
    }

    function give(to: Being, key?: string, from?: string): Thing | undefined {
      const kind = key ?? VIRTUE_GIVEN[random(VIRTUE_GIVEN.length)]!;
      if (!VIRTUE_GIVEN.includes(kind)) return undefined;
      to.sound(0x5b4);
      to.tellCliloc(1062317); // For your valor in combating the fallen beast, a special artifact has been bestowed on you.
      let where: 'pack' | 'bank' | 'feet' = 'pack';
      // Into their pack if it has room, else their bank box, else at their feet.
      const graphic = VIRTUE_ARTIFACTS.find((one) => one.key === kind)?.graphic;
      const room = (box: Thing): boolean => graphic === undefined || box.fits(graphic, 1);
      let made = to.pack && room(to.pack) ? to.pack.add(kind, 1) : undefined;
      if (!made && to.bankBox.contents().length < 125 && room(to.bankBox)) {
        made = to.bankBox.add(kind, 1);
        where = 'bank';
        if (made) to.tellCliloc(1079730); // The item has been placed into your bank box.
      }
      if (!made) {
        made = to.drop(kind, 1);
        where = 'feet';
        to.tellCliloc(1072523); // You find an artifact, but your backpack and bank are too full to hold it.
      }
      if (!made) return undefined;
      given.set(kind, (given.get(kind) ?? 0) + 1);
      engine.announce('virtue.artifact', {
        ...engine.describe(to),
        artifact: kind,
        where,
        ...(from ? { from } : {}),
      });
      return made;
    }

    onDeath((victim, killer) => {
      if (!mine.drops || !engine.era.atLeast('ml') || victim.isPlayer) return;
      if (!killer?.isPlayer || killer.dead || victim.noKillAwards) return;
      if (victim.summoned || victim.masterSerial !== undefined) return;
      if (victim.data['championSpawn'] !== undefined || victim.data['championOf'] !== undefined)
        return;
      if (victim.data['givenSpecialArtifact'] === true) return;
      const fame = victim.natural?.fame ?? 0;
      if (fame <= 0 || killer.map !== victim.map || killer.distanceTo(victim) > 18) return;
      if (!counts(victim) || !counts(killer)) return;
      const luck = Math.max(0, propertyOf(killer, 'luck'));
      const points = pointsOf(killer) + Math.max(0, Math.trunc(fame * (1 + Math.sqrt(luck) / 100)));
      setPoints(killer, points);
      if (A * Math.pow(10, B * points) <= Math.random()) return;
      if (!give(killer, undefined, victim.kind)) return;
      victim.data['givenSpecialArtifact'] = true;
      setPoints(killer, 0);
    });

    // ---- the Ankh Pendant -----------------------------------------------------------------

    const meditationOf = (who: Being): Meditation | undefined =>
      who.saved['ankhPendant'] as Meditation | undefined;
    const wears = (who: Being, kind: string): boolean =>
      who.worn().some(({ thing, layer }) => layer === NECK && thing.kind === kind);

    /** On a shrine of its virtue, on Felucca or Trammel, in no town or dungeon. */
    function onShrine(who: Being, virtue: string): boolean {
      if (who.map !== 0 && who.map !== 1) return false;
      const place = engine.placeAt({ map: who.map, x: who.x, y: who.y, z: who.z });
      if (place?.kind === 'town' || place?.kind === 'dungeon') return false;
      const shrine = SHRINES.find((one) => one.virtue === virtue);
      return (
        shrine !== undefined &&
        who.x >= shrine.at[0] &&
        who.x < shrine.at[0] + 2 &&
        who.y >= shrine.at[1] &&
        who.y < shrine.at[1] + 2
      );
    }

    const waitTold = (who: Being, until: number): void => {
      const left = until - Date.now();
      if (left >= HOUR)
        who.tellCliloc(1079550, undefined, { args: String(Math.floor(left / HOUR)) }); // You can improve your fortunes again in about ~1_TIME~ hours.
      else who.tellCliloc(1079547); // Your fortunes are about to improve.
    };

    function lay(who: Being, meditation: Meditation | undefined): void {
      if (meditation)
        who.data[PENDANT] = {
          regenHits: meditation.regenHits,
          regenStam: meditation.regenStam,
          regenMana: meditation.regenMana,
        };
      else delete who.data[PENDANT];
    }

    onSpeech((speaker, text) => {
      if (!speaker.isPlayer || !engine.era.atLeast('ml')) return;
      const shrine = SHRINES.find((one) => one.word === text.trim().toLowerCase());
      if (!shrine || !wears(speaker, 'ankh pendant') || !onShrine(speaker, shrine.virtue)) return;
      const held = meditationOf(speaker);
      if (held && held.until > Date.now()) {
        const virtue = SHRINES.find((one) => one.virtue === held.virtue);
        return speaker.tellCliloc(1079544, undefined, {
          args: `#${virtue?.cliloc ?? shrine.cliloc}`,
        }); // You already feel ~1_VIRTUE~ from your earlier contemplation of the virtues.
      }
      const cooled = Number(speaker.saved['ankhCooldown'] ?? 0);
      if (cooled > Date.now()) return waitTold(speaker, cooled);
      const meditation: Meditation = {
        virtue: shrine.virtue,
        until: Date.now() + HOUR,
        ...shrineBonus(shrine.virtue),
      };
      speaker.save('ankhPendant', meditation);
      lay(speaker, meditation);
      speaker.tellCliloc(1079546, undefined, { args: `#${shrine.cliloc}` }); // You feel ~1_VIRTUE~ as you contemplate the virtues.
    });

    // ---- the 10th Anniversary Sculpture ----------------------------------------------------

    const luckOf = (who: Being): number => {
      const level =
        use<{ rewardsOf(who: Being): { level: number } }>('veteran-rewards')?.rewardsOf(who)
          .level ?? 0;
      return Math.min(1000, 200 + level * 50);
    };

    function touchSculpture(by: Being): void {
      const lucky = Number(by.saved['sculptureLuckUntil'] ?? 0) > Date.now();
      if (lucky) by.tellCliloc(1079534); // You're still feeling lucky from the last time you touched the sculpture.
      const cooled = Number(by.saved['sculptureCooldown'] ?? 0);
      if (cooled > Date.now()) {
        if (!lucky) {
          const left = cooled - Date.now();
          if (left >= HOUR)
            by.tellCliloc(1079550, undefined, { args: String(Math.floor(left / HOUR)) });
          else if (left >= 60_000)
            by.tellCliloc(1079548, undefined, { args: String(Math.floor(left / 60_000)) }); // You can improve your fortunes in about ~1_TIME~ minutes.
          else by.tellCliloc(1079547);
        }
        return;
      }
      const luck = luckOf(by);
      by.save('sculptureLuckUntil', Date.now() + HOUR);
      by.save('sculptureLuck', luck);
      by.save('sculptureCooldown', Date.now() + DAY);
      by.data[SCULPTURE] = { luck };
      by.tellCliloc(1079551); // Your luck just improved!
      by.refreshStatus();
    }

    /** What has run out: a pendant's hour (and a day's wait begins), a sculpture's luck. */
    function check(who: Being): void {
      const meditation = meditationOf(who);
      if (meditation && meditation.until <= Date.now()) {
        who.save('ankhPendant', undefined);
        who.save('ankhCooldown', Date.now() + DAY);
        lay(who, undefined);
        who.tellCliloc(1079553); // The effects of meditating at the shrine have worn off.
      } else lay(who, meditation);
      const until = Number(who.saved['sculptureLuckUntil'] ?? 0);
      if (until && until <= Date.now()) {
        who.save('sculptureLuckUntil', undefined);
        who.save('sculptureLuck', undefined);
        delete who.data[SCULPTURE];
        who.tellCliloc(1079552); // Your luck just ran out.
        who.refreshStatus();
      } else if (until) who.data[SCULPTURE] = { luck: Number(who.saved['sculptureLuck'] ?? 0) };
    }
    onLogin(check);
    every(60, () => {
      for (const who of shard.everyone()) if (who.isPlayer) check(who);
    });

    provide('virtue-artifacts', {
      give: (to: Being, key?: string) => give(to, key),
      pointsOf,
      setPoints,
      touchSculpture,
      describe: (saved: Readonly<Record<string, unknown>>) => {
        const meditation = saved['ankhPendant'] as Meditation | undefined;
        const left = (until: unknown): number | null =>
          typeof until === 'number' && until > Date.now()
            ? Math.ceil((until - Date.now()) / 1000)
            : null;
        return {
          points: Number(saved['virtuePoints'] ?? 0),
          pendant:
            meditation && meditation.until > Date.now()
              ? {
                  virtue: meditation.virtue,
                  regenHits: meditation.regenHits,
                  regenStam: meditation.regenStam,
                  regenMana: meditation.regenMana,
                  seconds: left(meditation.until),
                }
              : null,
          pendantWaitSeconds: left(saved['ankhCooldown']),
          sculptureLuck: left(saved['sculptureLuckUntil'])
            ? Number(saved['sculptureLuck'] ?? 0)
            : 0,
          sculptureLuckSeconds: left(saved['sculptureLuckUntil']),
          sculptureWaitSeconds: left(saved['sculptureCooldown']),
        };
      },
      status: () => ({
        drops: mine.drops,
        dungeons: [...VIRTUE_DUNGEONS],
        artifacts: VIRTUE_GIVEN.map((key) => ({ key, given: given.get(key) ?? 0 })),
      }),
    } satisfies VirtueArtifacts);
  },
  {
    about:
      "The tenth anniversary's virtue artifacts, from Mondain's Legacy on: fifteen things (the Virtue Armor Set's seven armour pieces among them) from the creatures of seven dungeons, by fame and luck; the Ankh Pendant's shrines and the sculpture's luck.",
    since: 'ml',
  },
);
