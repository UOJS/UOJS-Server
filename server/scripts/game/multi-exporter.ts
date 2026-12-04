import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';

const MAX_AREA = 192 * 192;
const MAX_COMPONENTS = 60_000;
const NAME = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const USAGE = 'exportmulti <name> [loose] [minZ maxZ]';

interface Component {
  graphic: number;
  hue: number;
  x: number;
  y: number;
  z: number;
  amount: number;
}

interface MultiExport {
  format: 'uojs-multi';
  version: 1;
  name: string;
  bounds: { x: number; y: number; width: number; height: number };
  components: Component[];
}

function pickSpot(by: Being, prompt: string, then: (spot: Required<Spot>) => void): void {
  by.pickThen(
    (picked) => {
      if (!picked) return;
      const at = picked.thing ? picked.thing.spot : picked.spot;
      if (!at) return by.tell('Target ground or scenery to choose a location.');
      then({ x: at.x, y: at.y, z: at.z ?? by.z, map: at.map ?? by.map });
    },
    prompt,
    { ground: true },
  );
}

function validZ(z: number): boolean {
  return Number.isInteger(z) && z >= -128 && z <= 127;
}

function confirm(
  by: Being,
  title: string,
  detail: string,
  label: string,
  accept: () => void,
): void {
  by.showThen(
    {
      width: 390,
      height: 130,
      parts: [
        { x: 20, y: 16, text: title },
        { x: 20, y: 49, text: detail },
        { x: 20, y: 87, button: 'accept', id: 1 },
        { x: 49, y: 87, text: label },
        { x: 188, y: 87, button: 'cancel' },
        { x: 217, y: 87, text: 'Cancel' },
      ],
    },
    (answer) => {
      if (answer?.button === 'accept') accept();
    },
  );
}

export default system('multi-exporter', ({ command, engine, shard, store, api }) => {
  const template = (name: string) => store.get<MultiExport>(name);

  command('exportmulti', {
    access: 'admin',
    usage: USAGE,
    help: 'captures placed scenery between two corners as a reusable multi',
    run(by, args) {
      const name = args[0]?.toLowerCase() ?? '';
      const loose = args[1]?.toLowerCase() === 'loose';
      const heights = args.slice(loose ? 2 : 1);
      const minZ = heights.length === 0 ? -128 : Number(heights[0]);
      const maxZ = heights.length === 0 ? 127 : Number(heights[1]);
      if (
        !NAME.test(name) ||
        (heights.length !== 0 && heights.length !== 2) ||
        !validZ(minZ) ||
        !validZ(maxZ) ||
        minZ > maxZ
      )
        return by.tell(
          `Usage: [${USAGE}. Use a name with letters, digits, hyphens or underscores.`,
        );
      const taken = () => by.tell('That multi name is already in use. Choose another name.');
      if (template(name)) return taken();

      pickSpot(by, 'Target one corner of the build.', (first) => {
        pickSpot(by, 'Target the opposite corner of the build.', (second) => {
          const { map } = first;
          if (second.map !== map) return by.tell('Both corners must be on the same facet.');
          const left = Math.min(first.x, second.x);
          const top = Math.min(first.y, second.y);
          const width = Math.abs(first.x - second.x) + 1;
          const height = Math.abs(first.y - second.y) + 1;
          const size = engine.mapSize(map);
          if (left < 0 || top < 0 || left + width > size.width || top + height > size.height)
            return by.tell('The selection is outside the facet.');
          if (width * height > MAX_AREA)
            return by.tell(`Select at most ${MAX_AREA.toLocaleString()} tiles.`);

          pickSpot(
            by,
            'Target the origin of the multi, at the height used for placement.',
            (origin) => {
              if (
                origin.map !== map ||
                origin.x < left ||
                origin.x >= left + width ||
                origin.y < top ||
                origin.y >= top + height ||
                !validZ(origin.z)
              )
                return by.tell('The origin must be inside the selection, at a valid height.');

              const components: Component[] = [];
              for (let y = top; y < top + height; y++) {
                for (let x = left; x < left + width; x++) {
                  for (const thing of shard.thingsAt({ map, x, y })) {
                    const z = thing.spot?.z;
                    if (z === undefined || z < minZ || z > maxZ || thing.hidden) continue;
                    if (!thing.fixed && (!loose || !thing.movable)) continue;
                    if (thing.graphic < 1 || thing.graphic > 0xffff) continue;
                    components.push({
                      graphic: thing.graphic,
                      hue: thing.hue,
                      x: x - origin.x,
                      y: y - origin.y,
                      z: z - origin.z,
                      amount: thing.amount,
                    });
                    if (components.length > MAX_COMPONENTS)
                      return by.tell('The selection has too many pieces. Export it in sections.');
                  }
                }
              }
              if (components.length === 0)
                return by.tell('No placed scenery matched the selection.');
              components.sort(
                (a, b) =>
                  a.z - b.z ||
                  a.y - b.y ||
                  a.x - b.x ||
                  a.graphic - b.graphic ||
                  a.hue - b.hue ||
                  a.amount - b.amount,
              );
              const captured: MultiExport = {
                format: 'uojs-multi',
                version: 1,
                name,
                bounds: { x: left - origin.x, y: top - origin.y, width, height },
                components,
              };
              confirm(
                by,
                'Export multi',
                `${width} × ${height} tiles, ${components.length} components`,
                'Save export',
                () => {
                  if (template(name)) return taken();
                  store.set(name, captured);
                  by.tell(`Saved "${name}". Download it from the Multi Exporter API.`);
                },
              );
            },
          );
        });
      });
    },
  });

  command('placemulti', {
    access: 'admin',
    usage: 'placemulti <name>',
    help: 'places a saved multi at the selected origin as fixed scenery',
    run(by, args) {
      const name = args[0]?.toLowerCase() ?? '';
      const saved = NAME.test(name) && args.length === 1 ? template(name) : undefined;
      if (!saved) return by.tell('Unknown multi. Use [placemulti <name>.');
      pickSpot(by, 'Target the destination origin of the multi.', (origin) => {
        const { map } = origin;
        const { x, y, width, height } = saved.bounds;
        const size = engine.mapSize(map);
        if (
          origin.x + x < 0 ||
          origin.y + y < 0 ||
          origin.x + x + width > size.width ||
          origin.y + y + height > size.height
        )
          return by.tell('The multi would extend beyond the facet.');
        const pieces = saved.components.map((piece) => ({
          spot: { map, x: origin.x + piece.x, y: origin.y + piece.y, z: origin.z + piece.z },
          piece,
        }));
        if (pieces.some(({ spot }) => !validZ(spot.z)))
          return by.tell(
            'Choose an origin that keeps all components within the facet’s height limits.',
          );
        confirm(
          by,
          'Place multi',
          `Place ${pieces.length} fixed components at (${origin.x}, ${origin.y}, ${origin.z})?`,
          'Place multi',
          () => {
            const placed: Thing[] = [];
            try {
              for (const { piece, spot } of pieces) {
                const item = shard.create(piece.graphic, spot, piece.amount);
                if (!item) throw new Error('Component could not be created.');
                placed.push(item);
                if (!item.place(spot)) throw new Error('Component could not be placed.');
                item.setHue(piece.hue);
                item.setFixed(true);
              }
            } catch {
              for (const item of placed) item.remove();
              return by.tell('Placement failed. The partial copy was removed.');
            }
            by.tell(`Placed "${name}" with ${placed.length} components.`);
          },
        );
      });
    },
  });

  api({
    reads: {
      list: {
        summary: 'Lists saved multi exports by name.',
        read: () => store.keys().sort(),
      },
      export: {
        summary: 'Downloads a saved multi as versioned JSON.',
        params: { name: { label: 'Multi name', type: 'text', maxLength: 64 } },
        read: ({ name }) => template(String(name).toLowerCase()) ?? null,
      },
    },
  });
});
