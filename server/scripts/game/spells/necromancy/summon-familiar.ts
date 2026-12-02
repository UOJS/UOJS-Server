import { spell } from '@uojs/server/scripting';
import { pickFromSheet, pickFromThen, previews, windowKind } from '../../_ui/index.ts';
import { FAMILIARS } from '../../magic/necromancy.ts';
import { necromancy } from './_necro.ts';

const FAMILIAR_WINDOW = windowKind(0x7d4b, import.meta.url, 'a familiar to summon');

type Familiar = (typeof FAMILIARS)[number];

/** The familiars to choose from, each with the Necromancy and Spirit Speak it takes. */
const familiars = () => ({
  title: 'Chose thy familiar...',
  items: FAMILIARS,
  label: (one: Familiar) => `${one.name} (${one.skill} Necromancy and Spirit Speak)`,
  width: 440,
  height: 240,
  kind: FAMILIAR_WINDOW,
});

previews(
  'summon familiar',
  { 'the five': () => pickFromSheet(familiars(), 0) },
  { description: "A necromancer's Summon Familiar, cast: which to call.", file: import.meta.url },
);

/** Calls a familiar to the caster, of the five their Necromancy and Spirit Speak allow: a horde minion, a shadow wisp, a dark wolf, a death adder or a vampire bat. A necromancer's spell, from Age of Shadows on. */
export default spell('Summon Familiar', {
  book: 112,
  circle: 1,
  words: 'Kal Xen Bal',
  reagents: ['bat wing', 'grave dust', 'daemon blood'],
  skill: 30,
  mana: 17,
  castSeconds: 2.25,
  since: 'aos',
  canCast: (caster) =>
    necromancy(caster)?.hasFamiliar(caster) ? 'You already have a familiar.' : undefined,
  cast(caster) {
    const choose = (): void =>
      void pickFromThen(caster, familiars(), (picked) => {
        if (!picked) return caster.tell('You decide not to summon a familiar.');
        const problem = necromancy(caster)?.summonFamiliar(caster, picked.kind);
        if (!problem) return;
        caster.tell(problem);
        if (problem.startsWith('That familiar requires')) choose();
      });
    choose();
  },
});
