import { creature } from '@uojs/server/scripting';
import { LAYER, WOMEN } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The Arena Manager, at each of High Seas' duelling arenas from Publish 73
 * (17 November 2011): a woman in plate haidate, a plate breastplate, plate
 * gloves and a bonnet of hue 1173, sandals, and a spellbook of hue 1168 in
 * hand. She keeps a stable as an animal trainer does, for duellists who
 * bring more pets than a duel allows (game/creatures/stables.ts), sells and
 * teaches nothing, and offers life to a ghost who comes within four tiles of
 * her (game/features/arenas/index.ts). She stands where the arena puts her.
 */
export default creature(
  'arena manager',
  townsperson('the Arena Manager', 0, {
    givenNames: WOMEN,
    bodies: [401],
    since: 'hs',
    wears: [
      [0x278d, LAYER.pants, 1173], // plate haidate
      [0x1c04, LAYER.innerTorso, 1173], // female plate chest
      [0x1414, LAYER.gloves, 1173], // plate gloves
      [0x1719, LAYER.helm, 1173], // bonnet
      [0x170d, LAYER.shoes, 0], // sandals
      [0x0efa, LAYER.oneHanded, 1168], // spellbook
    ],
  }),
);
