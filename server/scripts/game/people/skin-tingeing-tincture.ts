import { item, type Being, type Thing } from '@uojs/server/scripting';
import { Sheet, previews, windowKind } from '../_ui/index.ts';

/**
 * The skin tingeing tincture of Stygian Abyss (1114770, "Apply Directly to
 * Forehead", 1114771), which provisioners, gypsy maidens and alchemists sell
 * for 1,255 gold: a bottle the colour of hair dye's, in hue 90.
 *
 * Used from the pack, it opens the game's window of the skins one's people
 * may have: a human's 57 (1002 to 1058), an elf's 32, a gargoyle's 25 (1755
 * to 1779), each a swatch, beside one's body in the skin chosen (one's own
 * until one is). Okay takes the skin chosen, for good, and the tincture is
 * used up; Okay with none chosen, Cancel or a close changes nothing and
 * keeps it. It must still be in the pack.
 *
 * The game's window lists a human's skins and a gargoyle's one below theirs
 * (from 1001 and 1754), so that its first two give the same skin and its
 * last is never had, and shows an elf's a shade off: here each swatch is the
 * skin it gives, and every one of the people's is offered.
 */

const TINCTURE = 0x0eff;
const HUMAN_SKINS = Array.from({ length: 57 }, (_, i) => 1002 + i);
const ELF_SKINS = [
  0x4de, 0x76c, 0x835, 0x430, 0x24d, 0x24e, 0x24f, 0x0bf, 0x4a7, 0x361, 0x375, 0x367, 0x3e8, 0x3de,
  0x353, 0x903, 0x76d, 0x384, 0x579, 0x3e9, 0x374, 0x389, 0x385, 0x376, 0x53f, 0x381, 0x382, 0x383,
  0x76b, 0x3e5, 0x51d, 0x3e6,
];
const GARGOYLE_SKINS = Array.from({ length: 25 }, (_, i) => 1755 + i);
const HAIR = 11,
  BEARD = 16;
const WINDOW = windowKind(0x7e9a, import.meta.url, 'the skin tingeing tincture');

type Race = 'human' | 'elf' | 'gargoyle';
type Press = number | 'okay' | 'cancel';

/** The skins one's people may have. */
export const skinsOf = (race: Race): readonly number[] =>
  race === 'elf' ? ELF_SKINS : race === 'gargoyle' ? GARGOYLE_SKINS : HUMAN_SKINS;

/** The picture of a body in the client's paperdoll: a man's or a woman's of each people. */
const bodyPicture = (race: Race, female: boolean): number =>
  race === 'elf'
    ? female
      ? 15
      : 14
    : race === 'gargoyle'
      ? female
        ? 665
        : 666
      : female
        ? 13
        : 12;

/**
 * The game's window: the skins as swatches in rows (eight to a row for a
 * human, six for the others, set further in), each a button standing for
 * its place in the list; the body in the skin chosen, or in one's own; Okay
 * and Cancel.
 */
export function tinctureSheet(race: Race, female: boolean, shown: number): Sheet<Press> {
  const skins = skinsOf(race);
  const across = race === 'human' ? 8 : 6;
  const start = race === 'human' ? 40 : 80;
  const sheet = new Sheet<Press>({
    width: 460,
    height: 300,
    frame: 2620,
    kind: WINDOW,
    at: [50, 50],
  });
  skins.forEach((skin, i) => {
    const [x, y] = [start + (i % across) * 21, start + Math.floor(i / across) * 22];
    sheet.picture(x, y, 210, skin).button(x, y, i, [212, 212]);
  });
  return sheet
    .picture(240, 0, bodyPicture(race, female), shown & 0x7fff)
    .button(250, 260, 'okay', [239, 238])
    .button(50, 260, 'cancel', [242, 241]);
}

previews(
  'skin tingeing tincture',
  {
    "a human man's skins": () => tinctureSheet('human', false, 1002),
    "an elf woman's skins": () => tinctureSheet('elf', true, ELF_SKINS[0]!),
    "a gargoyle man's skins": () => tinctureSheet('gargoyle', false, 1755),
  },
  {
    description: 'A skin tingeing tincture: a new skin, of those of one’s people.',
    file: import.meta.url,
  },
);

const inPack = (by: Being, thing: Thing): boolean =>
  thing.exists && by.pack !== undefined && thing.isWithin(by.pack);

/** Gives someone a skin, for good, keeping their hair and beard as they are. */
function tinge(by: Being, skin: number): void {
  const worn = by.worn();
  const [hair, beard] = [HAIR, BEARD].map(
    (layer) => worn.find((one) => one.layer === layer)?.thing,
  );
  by.setRace(by.race, {
    hue: skin,
    hair: hair?.graphic ?? 0,
    hairHue: hair?.hue ?? 0,
    beard: beard?.graphic ?? 0,
    beardHue: beard?.hue ?? 0,
  });
}

/** Shows the window with a skin chosen, or none yet, and goes on as it is answered. */
function choose(tincture: Thing, by: Being, chosen: number | undefined): void {
  const race = by.race;
  const skins = skinsOf(race);
  tinctureSheet(race, by.female, chosen ?? by.hue).showThen(by, (answer) => {
    const pressed = answer?.pressed;
    if (pressed === undefined || pressed === 'cancel') return;
    if (!inPack(by, tincture) || by.dead || by.race !== race) return;
    if (typeof pressed === 'number') return choose(tincture, by, skins[pressed] ?? chosen);
    if (chosen === undefined) return;
    tinge(by, chosen);
    tincture.remove();
  });
}

export default item('skin tingeing tincture', {
  graphic: TINCTURE,
  hue: 90,
  name: 'skin tingeing tincture',
  since: 'sa',
  onCreate(tincture) {
    tincture.set('cliloc', 1114770); // Skin Tingeing Tincture
  },
  onLook: () => ({ cliloc: 1114770 }), // Skin Tingeing Tincture
  tooltip: () => [{ cliloc: 1114771 }], // Apply Directly to Forehead
  onUse(tincture, by) {
    if (!by.isPlayer || !inPack(by, tincture)) return;
    choose(tincture, by, undefined);
  },
});
