import { system } from '@uojs/server/scripting';

/**
 * The weather, on Felucca and Trammel
 * in every era.
 *
 * Each facet has weathers of two sorts. Some stay where they are: Ice Island
 * snows (always, -15 degrees), and the lands about Covetous (between Vesper
 * and Minoc) and north of Britain about Despise rain half the time. Fifteen
 * more, each four hundred tiles square, wander the land (5120 by 4096,
 * never over one another), eight tiles at a time in a direction that changes
 * when they meet an edge or another.
 *
 * Every thirty seconds each weather moves on a stage of thirty: at its first
 * it decides whether it falls this time (its chance of rain or snow) and
 * whether the warmth is turned about (five in a hundred: rain then snows),
 * and a wandering one goes somewhere new. While it falls, those standing in
 * it are told: thickening by five a stage to seventy, then thinning to ten;
 * rain if warm, snow if not. Where it does not fall nothing is said, and the
 * client lets what it was showing fade.
 *
 * The dungeons, the jail and the rest of the world beyond 5120 lie outside
 * every weather. A facet the world does not have, or has not open in its
 * era, has none. Staff see where it is with "[weather".
 */

type Rect = readonly [x: number, y: number, width: number, height: number];
interface Weather {
  map: number;
  areas: Rect[];
  temperature: number;
  chance: number;
  extremeChance: number;
  /** For one that wanders: where it may go, and how far and which way each stage. */
  bounds?: Rect;
  speed: number;
  angle: { x: number; y: number };
  stage: number;
  active: boolean;
  extreme: boolean;
}

const FACETS = [0, 1];
const BOUNDS: Rect = [0, 0, 5120, 4096];
const random = (n: number): number => Math.floor(Math.random() * n);
const intersects = (a: Rect, b: Rect): boolean =>
  !(a[0] >= b[0] + b[2] || b[0] >= a[0] + a[2] || a[1] >= b[1] + b[3] || b[1] >= a[1] + a[3]);
const contains = (big: Rect, small: Rect): boolean =>
  small[0] >= big[0] &&
  small[1] >= big[1] &&
  small[0] + small[2] <= big[0] + big[2] &&
  small[1] + small[3] <= big[1] + big[3];
const covers = (r: Rect, x: number, y: number): boolean =>
  x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3];

export interface WeatherService {
  /** Each weather: its map, where it is, and whether it is falling. */
  list(): { map: number; areas: Rect[]; active: boolean; snow: boolean }[];
}

export default system(
  'weather',
  ({ engine, shard, provide, every, after, command }) => {
    const all: Weather[] = [];
    const conflict = (map: number, exclude: Weather | undefined, area: Rect): boolean =>
      all.some(
        (w) => w !== exclude && w.map === map && w.areas.some((one) => intersects(area, one)),
      );

    function add(
      map: number,
      areas: Rect[],
      temperature: number,
      chance: number,
      extremeChance: number,
      wander?: { speed: number; width: number; height: number },
    ): void {
      const weather: Weather = {
        map,
        areas,
        temperature,
        chance,
        extremeChance,
        speed: 0,
        angle: { x: 0, y: 0 },
        stage: 0,
        active: false,
        extreme: false,
      };
      if (wander) {
        let area: Rect | undefined;
        for (let i = 0; i < 10 && !area; i++) {
          const tried: Rect = [
            BOUNDS[0] + random(BOUNDS[2] - wander.width),
            BOUNDS[1] + random(BOUNDS[3] - wander.height),
            wander.width,
            wander.height,
          ];
          if (!conflict(map, undefined, tried)) area = tried;
        }
        if (!area) return;
        weather.areas = [area];
        weather.bounds = BOUNDS;
        weather.speed = wander.speed;
      }
      all.push(weather);
      // A first tick some way into the first thirty seconds, then every thirty.
      after((0.2 + Math.random() * 0.8) * 30, () => {
        tick(weather);
        every(30, () => tick(weather));
      });
    }

    function reposition(w: Weather): void {
      const [, , width, height] = w.areas[0]!;
      const b = w.bounds!;
      for (let i = 0; i < 10; i++) {
        const area: Rect = [
          b[0] + random(b[2] - width),
          b[1] + random(b[3] - height),
          width,
          height,
        ];
        if (!conflict(w.map, w, area)) return void (w.areas[0] = area);
      }
    }
    function newAngle(w: Weather): void {
      const angle = Math.random() * Math.PI * 2;
      w.angle = { x: Math.trunc(100 * Math.cos(angle)), y: Math.trunc(100 * Math.sin(angle)) };
    }
    function moveForward(w: Weather): void {
      for (let i = 0; i < 5; i++) {
        const old = w.areas[0]!;
        const area: Rect = [
          old[0] + Math.trunc((w.speed * w.angle.x) / 100),
          old[1] + Math.trunc((w.speed * w.angle.y) / 100),
          old[2],
          old[3],
        ];
        if (!conflict(w.map, w, area) && contains(w.bounds!, area)) return void (w.areas[0] = area);
        newAngle(w);
      }
    }

    function tick(w: Weather): void {
      if (w.stage === 0) {
        w.active = w.chance > random(100);
        w.extreme = w.extremeChance > random(100);
        if (w.speed > 0) {
          reposition(w);
          newAngle(w);
        }
      }
      if (w.active && engine.maps().some((map) => map.id === w.map && map.open)) {
        if (w.stage > 0 && w.speed > 0) moveForward(w);
        const temperature = w.extreme ? -w.temperature : w.temperature;
        const density = w.stage < 15 ? w.stage * 5 : Math.min(70, Math.max(10, 150 - w.stage * 5));
        const type = density === 0 ? 0xfe : temperature > 0 ? 0 : 2;
        for (const who of shard.players())
          if (who.map === w.map && w.areas.some((area) => covers(area, who.x, who.y)))
            who.showWeather(type, density, temperature);
      }
      w.stage = (w.stage + 1) % 30;
    }

    for (const map of FACETS) {
      // Ice Island.
      add(
        map,
        [
          [3850, 160, 390, 320],
          [3900, 480, 380, 180],
          [4160, 660, 150, 110],
        ],
        -15,
        100,
        5,
      );
      // About Covetous, between Vesper and Minoc; and north of Britain, about Despise.
      add(map, [[2425, 725, 250, 250]], 15, 50, 5);
      add(map, [[1245, 1045, 250, 250]], 15, 50, 5);
    }
    // Fifteen that wander, on each facet in turn.
    for (let i = 0; i < 15; i++)
      for (const map of FACETS) add(map, [], 15, 100, 5, { speed: 8, width: 400, height: 400 });

    const list = () =>
      all.map((w) => ({
        map: w.map,
        areas: [...w.areas],
        active: w.active,
        snow: (w.extreme ? -w.temperature : w.temperature) <= 0,
      }));

    command('weather', {
      access: 'gm',
      help: 'tells where the weather is on your map, and where it is falling',
      run(by) {
        const here = list().filter((w) => w.map === by.map);
        if (here.length === 0) return by.tell('There is no weather on this map.');
        by.tell(
          here
            .map(
              (w) =>
                `${w.areas.map((a) => `${a[0]},${a[1]} (${a[2]}x${a[3]})`).join(' + ')}: ${w.active ? (w.snow ? 'snowing' : 'raining') : 'dry'}`,
            )
            .join('; '),
        );
      },
    });

    provide('weather', { list } satisfies WeatherService);
  },
  'The weather: rain and snow on Felucca and Trammel, some staying put and some wandering.',
);
