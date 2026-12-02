import { system, type Being, type Spot } from '@uojs/server/scripting';
import { confirmDialog, noticeSheet, previews, windowKind } from '../_ui/index.ts';

/**
 * Young players, in every era.
 *
 * Every character made on a new account is young (where the world has a map
 * with Trammel's rules, which is what looks after them), until the account has
 * been played for forty hours in all (1019038); or, before Age of Shadows,
 * until they are 450 points of skill in all with eighty in one (1019036);
 * or until they murder; or until they say "I renounce my young player
 * status" and mean it. Characters made before this world had young players
 * are not young.
 *
 * Where Trammel's rules hold, outside its dungeons and champion spawns, a creature that is
 * nobody's does not attack a young player who has not attacked it first ("A
 * monster looks at you menacingly but does not attack."); from Mondain's
 * Legacy on, but for a few whose script says they heed none of it
 * (`ignoresYoungProtection`: the shadow knight, the butcher). A young player
 * cannot be poisoned (502808), keeps all they carry when they die (what
 * they wore goes into their pack), and as a ghost on Trammel, Ilshenar,
 * Malas or Tokuno is carried to the nearest healer (but for the samurai's and
 * ninja's quest grounds on Malas, from Samurai Empire on). They may not help older players (their pets they
 * may), nor travel to Felucca by magic or moongate (1049543). A healer (or
 * one that mends the young as one, `healsYoung`: Mondain's Legacy's
 * escortable healer) mends a young player's wounds, once every five minutes. They are called
 * so after their name: "(Young)".
 *
 * Kept in the system's store: each account's time played, and whose
 * characters are whose. Offered as "young".
 */

const ADULT_SECONDS = 40 * 3600;
const HEAL_EVERY = 5 * 60;
const HEALER_REACH = 4;
/** Where a young ghost on Trammel is carried: the nearest of these. */
const TRAMMEL_HEALERS: readonly [number, number, number][] = [
  [1481, 1612, 20],
  [2708, 2153, 0],
  [2249, 1230, 0],
  [5197, 3994, 37],
  [1412, 3793, 0],
  [3688, 2232, 20],
  [2578, 604, 0],
  [4397, 1089, 0],
  [5741, 3218, -2],
  [2996, 3441, 15],
  [624, 2225, 0],
  [1916, 2814, 0],
  [2929, 854, 0],
  [545, 967, 0],
  [3469, 2559, 36],
];
const ILSHENAR_HEALERS: readonly [number, number, number][] = [
  [1216, 468, -13],
  [723, 1367, -60],
  [745, 725, -28],
  [281, 1017, 0],
  [986, 1011, -32],
  [1175, 1287, -30],
  [1533, 1341, -3],
  [529, 217, -44],
  [1722, 219, 96],
];
const MALAS_HEALERS: readonly [number, number, number][] = [
  [2079, 1376, -70],
  [944, 519, -71],
];
/**
 * The "Samurai start location", "Ninja start location" and "Ninja cave"
 * on Malas, where the new samurai's and ninja's quests are
 * done, from Samurai Empire on: a young ghost there is not carried to a
 * healer, but stays to be raised by the
 * quests' own people and ankhs. As [x, y, width, height].
 */
const DOJO_QUESTS: readonly (readonly [number, number, number, number])[] = [
  [320, 690, 115, 100],
  [360, 795, 80, 40],
  [360, 960, 100, 215],
];
/** On Tokuno, from Samurai Empire. */
const TOKUNO_HEALERS: readonly [number, number, number][] = [
  [1166, 801, 27],
  [782, 1228, 25],
  [268, 624, 15],
];

/**
 * Where each dungeon is entered from, by the dungeon's name: a young ghost
 * who died in one is carried to the healer nearest its way in, not nearest
 * to where the dungeon itself lies on the map (Trammel's are far to the
 * east of the land, beside the Lost Lands). As [x, y] on the dungeon's map.
 */
const DUNGEON_ENTRANCES: Readonly<Record<string, readonly [number, number]>> = {
  Khaldun: [5882, 3819],
  Sanctuary: [764, 1646],
  'Painted Caves': [1716, 892],
  'Prism of Light': [3784, 1097],
  'Blighted Grove': [587, 1641],
  'Palace of Paroxysmus': [5574, 3024],
  Covetous: [2499, 916],
  Deceit: [4111, 429],
  Despise: [1296, 1082],
  Destard: [1176, 2635],
  Hythloth: [4722, 3814],
  Shame: [512, 1559],
  Wrong: [2042, 226],
  'Terathan Keep': [5426, 3120],
  Fire: [2922, 3402],
  Ice: [1996, 80],
  BlackthornDungeon: [6430, 2678],
  'Misc Dungeons': [1492, 1641],
  'Orc Cave': [1014, 1434],
  'Twisted Weald': [1450, 1473],
  'Rock Dungeon': [1788, 571],
  'Spider Cave': [1420, 910],
  'Spectre Dungeon': [1362, 1031],
  'Blood Dungeon': [1745, 1236],
  'Ankh Dungeon': [668, 928],
  'Wisp Dungeon': [652, 1301],
  'Exodus Dungeon': [827, 777],
  "Sorcerer's Dungeon": [546, 455],
  'Ancient Lair': [938, 494],
  Bedlam: [2068, 1372],
  Labyrinth: [1733, 978],
  TheCitadel: [1349, 769],
  Doom: [2357, 1268],
  'Doom Gauntlet': [2357, 1268],
  'Yomotsu Mines': [259, 783],
  "Fan Dancer's Dojo": [977, 223],
};

const DIED_WINDOW = windowKind(0x6f83, import.meta.url, 'a young player died');
const RENOUNCE_WINDOW = windowKind(0x6f84, import.meta.url, 'young status renounced');

/** What a young ghost is told, carried to a healer. */
export const youngDied = () =>
  noticeSheet({
    title: 'You have died.',
    text: 'As a young player you keep all that you carried, and you have been brought to the nearest healer, who can bring you back to life. Ask them, and they will.',
    width: 360,
    kind: DIED_WINDOW,
  });

/** "I renounce my young player status", asked if they mean it: OKAY renounces it. */
export const renounceYoung = () =>
  confirmDialog({
    title: "Renouncing 'Young Player' Status",
    text: "As a young player you are spared by monsters in Trammel's lands and cannot be poisoned, and you keep what you carry when you die. Renouncing it is for good.",
    kind: RENOUNCE_WINDOW,
  });

previews(
  'young player died',
  { told: () => youngDied() },
  {
    description: 'A young player dead, carried as a ghost to the nearest healer.',
    file: import.meta.url,
  },
);
previews(
  'young status renounced',
  { asked: () => renounceYoung() },
  {
    description: 'A young player says "I renounce my young player status": do they mean it?',
    file: import.meta.url,
  },
);

interface Account {
  seconds: number;
  /** Grown up, or renounced: no new character of it is young. */
  done?: boolean;
}

export interface Young {
  isYoung(who: Being): boolean;
  /** Ends someone's young status, and their account's, saying why if a cliloc is given. */
  grownUp(who: Being, cliloc?: number): void;
}

export default system(
  'young',
  ({
    engine,
    shard,
    store,
    provide,
    use,
    on,
    onLogin,
    onLogout,
    onDeath,
    onSpeech,
    every,
    forbid,
    nameAs,
  }) => {
    const isYoung = (who: Being): boolean => who.isPlayer && who.saved['young'] === true;
    const inDojoQuests = (who: Being): boolean =>
      who.map === 3 &&
      engine.era.atLeast('se') &&
      DOJO_QUESTS.some(
        ([x, y, w, h]) => who.x >= x && who.x < x + w && who.y >= y && who.y < y + h,
      );
    const accountOf = (serial: number): string | undefined =>
      store.get<string>(`character:${serial}`);
    const account = (name: string): Account =>
      store.get<Account>(`account:${name}`) ?? { seconds: 0 };
    const trammelRules = (map: number): boolean =>
      engine.maps().find((one) => one.id === map)?.trammelRules === true;
    /** When each was last healed, by serial, in the engine's seconds. */
    const healed = new Map<number, number>();
    /** When each was last told a monster held back, so as to say it once a minute. */
    const spared = new Map<number, number>();

    // Neither is kept for one who has left, but a healing still to be waited for.
    onLogout(({ serial }) => {
      spared.delete(serial);
      if (engine.now() - (healed.get(serial) ?? -Infinity) >= HEAL_EVERY) healed.delete(serial);
    });

    // A new character on a young account is young.
    on('character.created', (data) => {
      const [serial, name] = [Number(data['serial']), String(data['account'] ?? '')];
      if (!name) return;
      store.set(`character:${serial}`, name);
      const kept = account(name);
      store.set(`account:${name}`, kept);
      if (kept.done) return;
      // Young players are of a world with Trammel's rules, which is what looks after them.
      if (!engine.maps().some((map) => map.trammelRules && map.open)) return;
      const who = shard.being(serial);
      if (who) who.save('young', true);
      else store.set(`pending:${serial}`, true);
    });
    onLogin((who) => {
      if (store.get(`pending:${who.serial}`)) {
        store.delete(`pending:${who.serial}`);
        who.save('young', true);
      }
    });

    function grownUp(who: Being, cliloc?: number): void {
      const name = accountOf(who.serial);
      if (name) store.set(`account:${name}`, { ...account(name), done: true });
      // Every character of the account grows up with it.
      const theirs = name
        ? store
            .keys()
            .filter((key) => key.startsWith('character:') && store.get(key) === name)
            .map((key) => Number(key.slice('character:'.length)))
        : [who.serial];
      for (const serial of theirs) {
        store.delete(`pending:${serial}`);
        const one = shard.being(serial);
        if (!one || !isYoung(one)) continue;
        one.save('young', undefined);
        if (cliloc !== undefined) one.tellCliloc(cliloc);
        one.showAfresh();
      }
      if (isYoung(who)) {
        who.save('young', undefined);
        who.showAfresh();
      }
    }

    // Time played, by account; and before Age of Shadows, skill grows them up too.
    every(60, () => {
      const counted = new Set<string>();
      for (const who of shard.players()) {
        if (!isYoung(who)) continue;
        const name = accountOf(who.serial);
        if (name && !counted.has(name)) {
          counted.add(name);
          const kept = account(name);
          kept.seconds += 60;
          store.set(`account:${name}`, kept);
          if (kept.seconds >= ADULT_SECONDS) {
            grownUp(who, 1019038); // You are old enough to be considered an adult, and have outgrown your status as a young player!
            continue;
          }
        }
        if (!engine.era.atLeast('aos')) {
          const skills = engine.skillNames().map((skill) => who.skill(skill));
          if (
            skills.reduce((sum, points) => sum + points, 0) >= 450 &&
            skills.some((points) => points >= 80)
          )
            grownUp(who, 1019036); // You have successfully obtained a respectable skill level...
        }
        // A murderer is no longer young.
        if ((engine.character(who.serial)?.kills ?? 0) > 0) grownUp(who);
      }
    });

    // A healer mends the young: once every five minutes.
    every(2, () => {
      const now = engine.now();
      for (const who of shard.players()) {
        if (!isYoung(who) || who.dead || who.hits >= who.hitsMax) continue;
        const healer = who
          .nearby(HEALER_REACH)
          .find(
            (one) =>
              !one.isPlayer &&
              (one.kind === 'healer' || one.data['healsYoung'] === true) &&
              !one.dead,
          );
        if (!healer) continue;
        if (now - (healed.get(who.serial) ?? -Infinity) < HEAL_EVERY) continue;
        healed.set(who.serial, now);
        who.tellCliloc(501229, healer); // You look like you need some healing my child.
        who.sound(0x1f2);
        who.setHits(who.hitsMax);
      }
    });

    // Monsters leave them be where Trammel's rules hold, outside dungeons, unless they struck first.
    forbid('harm', (by, target) => {
      if (
        !isYoung(target) ||
        by.isPlayer ||
        by.masterSerial !== undefined ||
        !trammelRules(target.map)
      )
        return undefined;
      if (engine.placeAt(target)?.kind === 'dungeon') return undefined;
      // Nor within a champion spawn (game/features/champion-spawns/index.ts).
      if (use<{ within(spot: Spot): boolean }>('champion-spawns')?.within(target)) return undefined;
      if (by.quarrels.aggressors.has(target.serial)) return undefined;
      // Some creatures heed none of it, from Mondain's Legacy on: the shadow knight, the abysmal horror and their like.
      if (engine.era.atLeast('ml') && by.natural?.ignoresYoungProtection) return undefined;
      // Nor where their quest sets a creature on them (game/quests/quests.ts: IgnoreYoungProtection).
      if (
        use<{ ignoresYoung(who: Being, creature: Being): boolean }>('quests')?.ignoresYoung(
          target,
          by,
        )
      )
        return undefined;
      const now = engine.now();
      if (now - (spared.get(target.serial) ?? -Infinity) >= 60) {
        spared.set(target.serial, now);
        target.tellCliloc(1019067); // A monster looks at you menacingly but does not attack...
      }
      return 'They do not attack the young.';
    });

    // The young may help the young, and pets; not their elders.
    forbid('help', (by, target) => {
      if (!isYoung(by) || target.is(by) || !trammelRules(by.map)) return undefined;
      if (!target.isPlayer && target.masterSerial !== undefined) return undefined;
      if (target.isPlayer && !isYoung(target))
        return 'You can not perform beneficial acts on your target.';
      return undefined;
    });

    // As a ghost they are carried to the nearest healer, on Trammel, Ilshenar, Malas and Tokuno; but not from the dojos' quests.
    onDeath((victim) => {
      if (!isYoung(victim) || inDojoQuests(victim)) return;
      const list =
        victim.map === 1
          ? TRAMMEL_HEALERS
          : victim.map === 2
            ? ILSHENAR_HEALERS
            : victim.map === 3
              ? MALAS_HEALERS
              : victim.map === 4
                ? TOKUNO_HEALERS
                : undefined;
      if (!list) return;
      // One who died in a dungeon is measured from its way in.
      const place = engine.placeAt(victim);
      const entrance = place?.kind === 'dungeon' ? DUNGEON_ENTRANCES[place.name] : undefined;
      const [fromX, fromY] = entrance ?? [victim.x, victim.y];
      const nearest = list.reduce((best, spot) =>
        (spot[0] - fromX) ** 2 + (spot[1] - fromY) ** 2 <
        (best[0] - fromX) ** 2 + (best[1] - fromY) ** 2
          ? spot
          : best,
      );
      victim.moveTo({ map: victim.map, x: nearest[0], y: nearest[1], z: nearest[2] });
      engine.later(2.5, () => {
        const ghost = shard.being(victim.serial);
        if (ghost?.dead) youngDied().showThen(ghost, () => undefined);
      });
    });

    // "I renounce my young player status", and they are asked if they mean it.
    onSpeech((speaker, text, keywords) => {
      if (
        !isYoung(speaker) ||
        (!keywords.includes(0x35) && !/i renounce my young player status/i.test(text))
      )
        return;
      renounceYoung().showThen(speaker, (answer) => {
        if (answer?.pressed === true)
          grownUp(speaker, 502085); // You have chosen to renounce your `Young' player status.
        else speaker.tellCliloc(502086); // You have chosen not to renounce your `Young' player status.
      });
    });

    nameAs((who) => (isYoung(who) ? { after: '(Young)' } : undefined));

    provide('young', { isYoung, grownUp } satisfies Young);
  },
  'Young players: new characters spared by monsters in Trammel, kept from Felucca, unpoisonable, healed by healers, until they grow up.',
);
