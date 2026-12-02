import { skill, type Being } from '@uojs/server/scripting';
import type { TrackInfo } from './_tracking.ts';
import { pickFromSheet, pickFromThen, previews, sample, windowKind } from '../_ui/index.ts';

/**
 * Tracking.
 *
 * Asked what to track (animals, monsters, people or players), the tracker
 * either sees no evidence of anything (a first try of the skill, certain from
 * 21.1) or is shown, nearest first, up to twelve of that sort within ten
 * tiles and a tenth of their Tracking. Chosen, one is pointed at by the
 * arrow at the edge of the screen, which follows them for as long as they
 * stay within twice that distance, and is lost after.
 *
 * From Age of Shadows on the dead cannot be tracked, and a player is found
 * only against their Hiding and Stealth, by the tracker's Tracking and
 * Detecting Hidden; a necromancer's form changes how hard: a Horrific Beast
 * is easier, a vampire and a wraith harder. From Samurai Empire on the chance
 * is fifty times twice the Tracking and the Detecting Hidden over the Hiding
 * and Stealth, with no roll of luck in it, and
 * whom one chose to track, and where they stood, is kept (_tracking.ts).
 * From Mondain's Legacy on the tracker's Tracking counts half against an elf.
 *
 * The sort of each body is the client's (Being.bodyType).
 */
type Sort = 'animals' | 'monsters' | 'people' | 'players';
const SORTS: readonly Sort[] = ['animals', 'monsters', 'people', 'players'];
const NONE: Readonly<Record<Sort, number>> = {
  animals: 502991,
  monsters: 502993,
  people: 502995,
  players: 502995,
};

/** Who each tracker follows, and the timer that keeps the arrow on them. */
const following = new Map<number, { target: number; stop: () => void }>();

const isSort = (who: Being, sort: Sort): boolean => {
  if (sort === 'players') return who.isPlayer;
  if (who.isPlayer) return false;
  if (sort === 'animals') return who.bodyType === 'animal';
  if (sort === 'monsters') return who.bodyType === 'monster' || who.bodyType === 'sea monster';
  return who.bodyType === 'human';
};

/** From Age of Shadows on, finding a player is Tracking and Detecting Hidden against their Hiding and Stealth. */
export function found(by: Being, who: Being): boolean {
  if (!by.engine.era.atLeast('aos') || !who.isPlayer) return true;
  let tracking = Math.round(by.skill('Tracking') * 10);
  // From Mondain's Legacy on an elf takes twice the Tracking to find.
  if (by.engine.era.atLeast('ml') && who.race === 'elf') tracking = Math.trunc(tracking / 2);
  const detect = Math.round(by.skill('Detecting Hidden') * 10);
  let divisor = Math.round(who.skill('Hiding') * 10) + Math.round(who.skill('Stealth') * 10);
  const form = by.engine
    .service<{ formOf(who: Being): string | undefined }>('necromancy')
    ?.formOf(who);
  if (form === 'horrific beast') divisor -= 200;
  else if (form === 'vampiric embrace' && divisor < 500) divisor = 500;
  else if (form === 'wraith form' && divisor <= 2000) divisor += 200;
  const chance =
    divisor <= 0
      ? 100
      : by.engine.era.atLeast('se')
        ? Math.trunc((50 * (tracking * 2 + detect)) / divisor)
        : (50 * (tracking + detect + 10 * (1 + Math.floor(Math.random() * 20)))) / divisor;
  return chance > Math.floor(Math.random() * 100);
}

function follow(by: Being, target: Being, range: number): void {
  following.get(by.serial)?.stop();
  let last = { x: -1, y: -1 };
  let live = true;
  const stop = (): void => {
    live = false;
    following.delete(by.serial);
  };
  following.set(by.serial, { target: target.serial, stop });
  const tick = (): void => {
    if (!live) return;
    if (
      by.gone ||
      target.gone ||
      target.map !== by.map ||
      by.distanceTo(target) > range ||
      (target.hidden && target.staffRank > by.staffRank)
    ) {
      stop();
      if (!by.gone) {
        by.pointAt();
        by.tellCliloc(503177); // You have lost your quarry.
      }
      return;
    }
    if (target.x !== last.x || target.y !== last.y) {
      last = { x: target.x, y: target.y };
      by.pointAt(target);
    }
    by.engine.later(2.5, tick);
  };
  by.engine.later(0.25, tick);
}

const TRACKING_WINDOW = windowKind(0x7d4a, import.meta.url, 'what to track');

/** What to track: animals, monsters, people or players. */
const sortsToTrack = () => ({
  title: 'Tracking',
  intro: 'What do you wish to track?',
  items: SORTS,
  label: (sort: Sort) => sort.replace(/^./, (c) => c.toUpperCase()),
  width: 240,
  height: 170,
  kind: TRACKING_WINDOW,
});

/** Those of that sort found, nearest first, by name: the one chosen is told by its place. */
const quarry = (names: readonly string[]) => ({
  title: 'Tracking',
  items: names.map((_, i) => i),
  label: (i: number) => names[i] ?? '',
  width: 260,
  kind: TRACKING_WINDOW,
});

previews(
  'tracking',
  {
    'what to track': { draw: () => pickFromSheet(sortsToTrack(), 0), leads: () => 'whom to track' },
    'whom to track': () => pickFromSheet(quarry(sample.names(5)), 0),
    'twelve found': () =>
      pickFromSheet(quarry(sample.names(12).map((name, i) => `${name} the ${i + 1}th`)), 0),
  },
  {
    description: 'Tracking used: what sort to look for, then which of them.',
    file: import.meta.url,
  },
);

export default skill('Tracking', {
  delay: 10,
  use(by) {
    by.tellCliloc(1011350); // What do you wish to track?
    const seen = by.checkSkill('Tracking', by.skill('Tracking') / 21.1);
    pickFromThen(by, sortsToTrack(), (sort) => {
      if (!sort) return;
      if (!seen) return by.tellCliloc(1018092); // You see no evidence of those in the area.
      by.checkSkill('Tracking', (by.skill('Tracking') - 21.1) / (100 - 21.1));
      const range = 10 + Math.floor(by.skill('Tracking') / 10);
      const aos = by.engine.era.atLeast('aos');
      const near = by.engine
        .beingsNear({ map: by.map, x: by.x, y: by.y, z: by.z }, range)
        .filter(
          (who) =>
            !who.is(by) &&
            (!aos || !who.dead) &&
            (!who.hidden || who.isPlayer || by.staffRank > who.staffRank) &&
            isSort(who, sort) &&
            found(by, who),
        )
        .sort((a, b) => by.distanceTo(a) - by.distanceTo(b))
        .slice(0, 12);
      if (near.length === 0) return by.tellCliloc(NONE[sort]);
      by.tellCliloc(1018093); // Select the one you would like to track.
      pickFromThen(by, quarry(near.map((who) => who.name)), (index) => {
        const target = index === undefined ? undefined : near[index];
        if (!target) return;
        follow(by, target, range * 2);
        if (by.engine.era.atLeast('se'))
          by.data['trackInfo'] = {
            target: target.serial,
            map: target.map,
            x: target.x,
            y: target.y,
          } satisfies TrackInfo;
      });
    });
    return 10;
  },
});
